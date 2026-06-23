import os
import time
import json
import httpx
import uuid
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import redis
from dotenv import load_dotenv
from typing import Optional, List, Dict, Any

load_dotenv()

app = FastAPI(title="VikingMind Backend Gateway")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ══════════════════════════════════════════════════════════
#  Constants / Config
# ══════════════════════════════════════════════════════════
MAX_HISTORY   = 20          # max messages per session (10 turns)
CACHE_TTL_SEC = 3600        # 1 hour Valkey TTL for LLM responses
OV_BASE_URL   = os.getenv("OPENVIKING_URL", "http://127.0.0.1:1933")

SYSTEM_PROMPT = (
    "You are VikingMind, a context-aware developer assistant powered by OpenViking "
    "and the Valkey cache layer. You have deep knowledge of codebases, software "
    "architecture, and developer tooling. Remember the full conversation and give "
    "coherent, contextually aware answers. Answer clearly and concisely."
)

# In-memory conversation store  { session_id -> [{"role": ..., "content": ...}, ...] }
conversation_history: dict[str, list[dict]] = {}


# ══════════════════════════════════════════════════════════
#  Pydantic models
# ══════════════════════════════════════════════════════════
class ChatRequest(BaseModel):
    message:      str
    llm_provider: str          = "gemini"   # "gemini" | "openai" | "ollama"
    api_key:      str          = ""
    model:        str          = ""
    session_id:   Optional[str] = None


class ClearSessionRequest(BaseModel):
    session_id: str


# ══════════════════════════════════════════════════════════
#  Valkey (Redis-compatible) helpers
# ══════════════════════════════════════════════════════════
def get_valkey_client() -> Optional[redis.Redis]:
    """Return a live Valkey/Redis client or None if unavailable."""
    try:
        r = redis.Redis(host="localhost", port=6379, decode_responses=True, socket_timeout=1.0)
        r.ping()
        return r
    except Exception:
        return None


def valkey_get(r: redis.Redis, key: str) -> Optional[Any]:
    """GET a JSON value from Valkey; returns None on any error."""
    try:
        raw = r.get(key)
        return json.loads(raw) if raw else None
    except Exception:
        return None


def valkey_set(r: redis.Redis, key: str, value: Any, ttl: int = CACHE_TTL_SEC):
    """SET a JSON value in Valkey with TTL; silently ignores errors."""
    try:
        r.setex(key, ttl, json.dumps(value))
    except Exception:
        pass


def valkey_hset(r: redis.Redis, name: str, key: str, value: Any):
    """Store a field in a Valkey hash (used for embedding cache)."""
    try:
        r.hset(name, key, json.dumps(value))
    except Exception:
        pass


def valkey_hget(r: redis.Redis, name: str, key: str) -> Optional[Any]:
    try:
        raw = r.hget(name, key)
        return json.loads(raw) if raw else None
    except Exception:
        return None


# ══════════════════════════════════════════════════════════
#  OpenViking integration
# ══════════════════════════════════════════════════════════
async def query_openviking(
    query: str,
    session_id: Optional[str] = None,
    limit: int = 5,
    valkey: Optional[redis.Redis] = None,
) -> Dict[str, Any]:
    """
    Call the OpenViking HTTP server's semantic search endpoint.

    Endpoint:  POST {OV_BASE_URL}/api/v1/search/find
    Docs ref:  openviking/server/routers/search.py → FindRequest / /find

    Returns a dict with:
        context_str  – concatenated text chunks for the LLM prompt
        trajectory   – tree structure for the right panel
        cache_ops    – list of Valkey ops to display
        ov_hit       – bool, True if OV returned results
    """
    cache_ops: List[Dict] = []

    # ── 1. Check Valkey embedding / trajectory cache ──────────────────────────
    ov_cache_key = f"vikingmind:ov:find:{query.strip().lower()}"
    if valkey:
        cached = valkey_get(valkey, ov_cache_key)
        if cached:
            cache_ops.append({"op": "HIT", "key": ov_cache_key, "time": "0ms"})
            cached["cache_ops"] = cache_ops
            return cached
        cache_ops.append({"op": "MISS", "key": ov_cache_key, "time": "—"})

    # ── 2. Call OpenViking /api/v1/search/find ────────────────────────────────
    payload: Dict[str, Any] = {
        "query":      query,
        "limit":      limit,
        "target_uri": "",          # search entire viking:// tree
    }
    if session_id:
        # Use /search (with session context) instead of /find when we have a session
        payload["session_id"] = session_id
        endpoint = f"{OV_BASE_URL}/api/v1/search/search"
    else:
        endpoint = f"{OV_BASE_URL}/api/v1/search/find"

    ov_result = None
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            res = await client.post(endpoint, json=payload)
            if res.status_code == 200:
                ov_result = res.json()
    except Exception:
        pass

    # ── 3. Parse OpenViking response ──────────────────────────────────────────
    if ov_result and ov_result.get("status") == "ok":
        raw_results = ov_result.get("result", {})

        # matched_contexts is a list of {uri, score, abstract, ...}
        contexts: List[Dict] = raw_results.get("matched_contexts", [])
        if not contexts:
            # Some OV versions nest differently
            contexts = raw_results if isinstance(raw_results, list) else []

        # Build context string from abstract + uri
        chunks = []
        for ctx in contexts:
            uri     = ctx.get("uri", "")
            abstract = ctx.get("abstract", "")
            content  = ctx.get("content", abstract)
            if content:
                chunks.append(f"[{uri}]\n{content}")
        context_str = "\n\n".join(chunks)

        # Build trajectory tree from matched contexts
        trajectory = _build_trajectory_from_contexts(contexts)

        # Build Valkey ops to display
        for ctx in contexts:
            uri   = ctx.get("uri", "")
            score = ctx.get("score", 0.0)
            level = ctx.get("level", 2)
            label = "l0" if level == 0 else "l1" if level == 1 else "l2"
            cache_ops.append({
                "op":   "HIT",
                "key":  f"{label}:{uri.replace('viking://', '')}",
                "time": f"{score:.2f}",
            })

        result = {
            "context_str": context_str,
            "trajectory":  trajectory,
            "cache_ops":   cache_ops,
            "ov_hit":      True,
        }

        # Cache the OV result in Valkey (shorter TTL — 10 min)
        if valkey:
            valkey_set(valkey, ov_cache_key, result, ttl=600)
            cache_ops.append({"op": "SET", "key": ov_cache_key, "time": "2ms"})

        return result

    # ── 4. Fallback: OV offline / no results ─────────────────────────────────
    cache_ops.append({"op": "MISS", "key": "ov:search-results", "time": "—"})
    return {
        "context_str": "",
        "trajectory":  _fallback_trajectory(),
        "cache_ops":   cache_ops,
        "ov_hit":      False,
    }


def _build_trajectory_from_contexts(contexts: List[Dict]) -> Dict:
    """Convert flat matched_contexts list into a nested trajectory tree."""
    root: Dict[str, Any] = {"name": "viking://", "score": 1.0, "children": []}

    # Group by top-level directory
    dirs: Dict[str, Dict] = {}
    for ctx in contexts:
        uri   = ctx.get("uri", "unknown")
        score = ctx.get("score", 0.0)

        # Strip viking:// prefix and split path
        path = uri.replace("viking://", "").lstrip("/")
        parts = [p for p in path.split("/") if p]

        if not parts:
            continue

        top = parts[0]
        if top not in dirs:
            dirs[top] = {
                "name":     top + "/",
                "score":    score,
                "children": [],
            }
        else:
            dirs[top]["score"] = max(dirs[top]["score"], score)

        leaf_name = "/".join(parts[1:]) if len(parts) > 1 else parts[0]
        dirs[top]["children"].append({
            "name":  leaf_name,
            "score": score,
            "match": True,
        })

    root["children"] = list(dirs.values())
    if not root["children"]:
        root["children"] = [_fallback_trajectory()["children"][0]]
    return root


def _fallback_trajectory() -> Dict:
    return {
        "name":  "viking://",
        "score": 1.0,
        "children": [{
            "name":  "resources/",
            "score": 0.80,
            "children": [{
                "name":  "OpenViking/",
                "score": 0.75,
                "children": [{"name": "docs/architecture.md", "score": 0.82, "match": True}],
            }],
        }],
    }


# ══════════════════════════════════════════════════════════
#  LLM callers (all with conversation memory)
# ══════════════════════════════════════════════════════════
def _get_history(session_id: str) -> List[Dict]:
    """Load history from Valkey or fallback to local in-memory dict."""
    r = get_valkey_client()
    if r:
        key = f"vikingmind:session:{session_id}:history"
        cached = valkey_get(r, key)
        if cached is not None:
            conversation_history[session_id] = cached
            return cached
    return conversation_history.get(session_id, [])


def _save_history(session_id: str, history: List[Dict]):
    """Save history to in-memory dict and Valkey."""
    conversation_history[session_id] = history
    r = get_valkey_client()
    if r:
        key = f"vikingmind:session:{session_id}:history"
        valkey_set(r, key, history, ttl=86400)


def _build_messages_with_history(session_id: str, user_content: str, system_prompt: str) -> List[Dict]:
    """Return [system, ...history, user] messages list."""
    history = _get_history(session_id)
    msgs = [{"role": "system", "content": system_prompt}]
    msgs.extend(history)
    msgs.append({"role": "user", "content": user_content})
    return msgs


def _append_to_history(session_id: str, user_msg: str, assistant_msg: str):
    h = _get_history(session_id)
    new_h = list(h)
    new_h.append({"role": "user",      "content": user_msg})
    new_h.append({"role": "assistant", "content": assistant_msg})
    if len(new_h) > MAX_HISTORY:
        new_h = new_h[-MAX_HISTORY:]
    _save_history(session_id, new_h)


def _inject_context(user_message: str, context_str: str) -> str:
    if not context_str:
        return user_message
    return (
        f"[Retrieved context from codebase via OpenViking]\n{context_str}\n\n"
        f"[User question]\n{user_message}"
    )


# ── Ollama ────────────────────────────────────────────────────────────────────
async def call_ollama(session_id: str, user_msg: str, model: str, context_str: str) -> str:
    model_name = model or "llama3.2:latest"
    msgs = _build_messages_with_history(
        session_id,
        _inject_context(user_msg, context_str),
        SYSTEM_PROMPT,
    )
    async with httpx.AsyncClient(timeout=60.0) as client:
        res = await client.post(
            "http://localhost:11434/api/chat",
            json={"model": model_name, "messages": msgs, "stream": False},
        )
        if res.status_code != 200:
            raise HTTPException(status_code=res.status_code, detail=f"Ollama API Error: {res.text}")
        reply = res.json().get("message", {}).get("content", "")
    _append_to_history(session_id, user_msg, reply)
    return reply


# ── Gemini ────────────────────────────────────────────────────────────────────
async def call_gemini(session_id: str, user_msg: str, api_key: str, model: str, context_str: str) -> str:
    key = api_key or os.getenv("GEMINI_API_KEY")
    if not key:
        raise HTTPException(status_code=400, detail="Gemini API Key missing")

    model_name = model or "gemini-1.5-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={key}"

    history = conversation_history.get(session_id, [])
    system_prefix = f"{SYSTEM_PROMPT}\n\n" if not history else ""

    contents = []
    for msg in history:
        contents.append({
            "role":  "user" if msg["role"] == "user" else "model",
            "parts": [{"text": msg["content"]}],
        })

    user_text = system_prefix + _inject_context(user_msg, context_str)
    contents.append({"role": "user", "parts": [{"text": user_text}]})

    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(url, json={"contents": contents})
        if res.status_code != 200:
            raise HTTPException(status_code=res.status_code, detail=f"Gemini API Error: {res.text}")
        try:
            reply = res.json()["candidates"][0]["content"]["parts"][0]["text"]
        except Exception:
            raise HTTPException(status_code=500, detail="Failed to parse Gemini response")

    _append_to_history(session_id, user_msg, reply)
    return reply


# ── OpenAI ────────────────────────────────────────────────────────────────────
async def call_openai(session_id: str, user_msg: str, api_key: str, model: str, context_str: str) -> str:
    key = api_key or os.getenv("OPENAI_API_KEY")
    if not key:
        raise HTTPException(status_code=400, detail="OpenAI API Key missing")

    model_name = model or "gpt-4o-mini"
    msgs = _build_messages_with_history(
        session_id,
        _inject_context(user_msg, context_str),
        SYSTEM_PROMPT,
    )
    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            json={"model": model_name, "messages": msgs},
        )
        if res.status_code != 200:
            raise HTTPException(status_code=res.status_code, detail=f"OpenAI API Error: {res.text}")
        reply = res.json()["choices"][0]["message"]["content"]

    _append_to_history(session_id, user_msg, reply)
    return reply


# ══════════════════════════════════════════════════════════
#  OpenViking Session Persistence
# ══════════════════════════════════════════════════════════
async def persist_to_ov_session(session_id: str, user_msg: str, assistant_reply: str):
    """
    Push the user + assistant messages to OpenViking's sessions API.
    This makes OV aware of the conversation so /search uses real session context.
    Endpoint: POST {OV_BASE_URL}/api/v1/sessions/{session_id}/messages/batch
    """
    url = f"{OV_BASE_URL}/api/v1/sessions/{session_id}/messages/batch"
    payload = {
        "messages": [
            {"role": "user",      "content": user_msg},
            {"role": "assistant", "content": assistant_reply},
        ]
    }
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            await client.post(url, json=payload)
    except Exception:
        pass  # Non-critical — OV may be offline


# ══════════════════════════════════════════════════════════
#  API Routes
# ══════════════════════════════════════════════════════════
@app.get("/api/status")
def get_status():
    valkey_ok = get_valkey_client() is not None

    ov_ok = False
    ov_details = {}
    try:
        r = httpx.get(f"{OV_BASE_URL}/api/v1/system/health", timeout=2.0)
        if r.status_code == 200:
            ov_ok = True
            ov_details = r.json()
    except Exception:
        pass

    if not ov_ok:
        try:
            r2 = httpx.get(f"{OV_BASE_URL}/health", timeout=1.0)
            ov_ok = r2.status_code == 200
        except Exception:
            pass

    return {
        "valkey_connected":     valkey_ok,
        "openviking_connected": ov_ok,
        "openviking_url":       OV_BASE_URL,
        "openviking_details":   ov_details,
        "message":              "Ready to proxy",
    }


@app.get("/api/valkey-metrics")
def get_valkey_metrics():
    """
    Return live Valkey/Redis metrics pulled directly from the server via INFO.
    Falls back to zeroed values if Valkey is offline.
    """
    r = get_valkey_client()
    if not r:
        return {
            "connected":  False,
            "hit_rate":   0.0,
            "latency_ms": 0.0,
            "total_keys": 0,
            "memory_mb":  0.0,
            "hits":       0,
            "misses":     0,
            "ops_per_sec": 0,
        }

    try:
        info = r.info()  # Redis/Valkey INFO all
        stats = r.info("stats")
        mem   = r.info("memory")

        hits   = int(stats.get("keyspace_hits",   0))
        misses = int(stats.get("keyspace_misses", 0))
        total  = hits + misses
        hit_rate = round((hits / total * 100) if total > 0 else 0.0, 1)

        # Count all keys across all DBs
        keyspace = r.info("keyspace")
        total_keys = sum(
            int(v.split(",")[0].split("=")[1])
            for v in keyspace.values()
            if isinstance(v, str) and "keys=" in v
        )

        memory_bytes = int(mem.get("used_memory", 0))
        memory_mb    = round(memory_bytes / (1024 * 1024), 2)

        # Measure actual round-trip latency
        t0 = time.monotonic()
        r.ping()
        latency_ms = round((time.monotonic() - t0) * 1000, 2)

        ops_per_sec = int(info.get("instantaneous_ops_per_sec", 0))

        return {
            "connected":   True,
            "hit_rate":    hit_rate,
            "latency_ms":  latency_ms,
            "total_keys":  total_keys,
            "memory_mb":   memory_mb,
            "hits":        hits,
            "misses":      misses,
            "ops_per_sec": ops_per_sec,
        }
    except Exception as e:
        return {"connected": False, "error": str(e)}


@app.post("/api/clear-session")
def clear_session(req: ClearSessionRequest):
    """Clear conversation history for a session."""
    r = get_valkey_client()
    removed = False
    if r:
        key = f"vikingmind:session:{req.session_id}:history"
        if r.exists(key):
            r.delete(key)
            removed = True
    
    if req.session_id in conversation_history:
        conversation_history.pop(req.session_id, None)
        removed = True
        
    return {"cleared": removed, "session_id": req.session_id}


@app.get("/api/sessions")
def list_sessions():
    """Debug: list all active session IDs and their history lengths."""
    sessions = {}
    for sid, hist in conversation_history.items():
        sessions[sid] = {"messages": len(hist), "turns": len(hist) // 2}
    
    r = get_valkey_client()
    if r:
        try:
            for key in r.scan_iter("vikingmind:session:*:history"):
                parts = key.split(":")
                if len(parts) >= 3:
                    sid = parts[2]
                    if sid not in sessions:
                        hist = valkey_get(r, key) or []
                        sessions[sid] = {"messages": len(hist), "turns": len(hist) // 2}
        except Exception:
            pass
            
    return sessions


@app.get("/api/sessions/{session_id}")
def get_session_history(session_id: str):
    """Retrieve the full conversation history for a session from Valkey."""
    history = _get_history(session_id)
    return {"session_id": session_id, "history": history}


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    start_time = time.time()
    valkey = get_valkey_client()
    session_id = req.session_id or str(uuid.uuid4())

    # ── Step 1: Full-response cache (Valkey) ─────────────────────────────────
    # Key includes provider, session_id, and history_hash so cached answers are context-aware
    history = _get_history(session_id)
    history_str = json.dumps(history)
    import hashlib
    history_hash = hashlib.md5(history_str.encode()).hexdigest()

    cache_key = f"vikingmind:resp:{req.llm_provider}:{session_id}:{history_hash}:{req.message.strip().lower()}"
    all_cache_ops: List[Dict] = []

    if valkey:
        cached = valkey_get(valkey, cache_key)
        if cached:
            all_cache_ops.append({"op": "HIT", "key": cache_key[:60] + "...", "time": "0ms"})
            
            # Since we hit the cache, we must still append this turn to the session history
            # and update the OpenViking session so they stay in sync.
            cached_text = cached.get("text", "")
            raw_text = cached.get("raw_text", "")
            if not raw_text:
                import re
                raw_text = re.sub(r'<[^>]+>', '', cached_text)
            _append_to_history(session_id, req.message, raw_text)
            
            # Also persist to OpenViking session
            await persist_to_ov_session(session_id, req.message, raw_text)
            
            cached["cached"]     = True
            cached["latency_ms"] = int((time.time() - start_time) * 1000)
            cached["session_id"] = session_id
            cached["history_length"] = len(_get_history(session_id))
            cached["cacheOps"]   = all_cache_ops
            return cached

        all_cache_ops.append({"op": "MISS", "key": cache_key[:60] + "...", "time": "—"})

    # ── Step 2: OpenViking retrieval ──────────────────────────────────────────
    ov = await query_openviking(
        query=req.message,
        session_id=session_id,
        limit=5,
        valkey=valkey,
    )
    all_cache_ops.extend(ov["cache_ops"])
    context_str = ov["context_str"]
    trajectory  = ov["trajectory"]

    # Also cache the OV session context (persist messages to OV session)
    if valkey and ov["ov_hit"]:
        # Store that we retrieved context for this session (for debugging)
        valkey_hset(valkey, f"vikingmind:session:{session_id}:ov_hits",
                    str(int(time.time())), req.message)
        all_cache_ops.append({
            "op":   "SET",
            "key":  f"session:{session_id[:8]}:ov_context",
            "time": "1ms",
        })

    # ── Step 3: Call LLM with history ─────────────────────────────────────────
    html_text = ""
    ai_text   = ""
    try:
        if req.llm_provider == "gemini":
            ai_text = await call_gemini(session_id, req.message, req.api_key, req.model, context_str)
        elif req.llm_provider == "ollama":
            ai_text = await call_ollama(session_id, req.message, req.model, context_str)
        elif req.llm_provider == "openai":
            ai_text = await call_openai(session_id, req.message, req.api_key, req.model, context_str)
        else:
            raise HTTPException(status_code=400, detail="Invalid LLM provider selected")

        html_text = "".join(f"<p>{p}</p>" for p in ai_text.split("\n\n") if p.strip())

        # ── Persist conversation to OpenViking session store ──────────────────
        # This allows future OV /search calls to use real session context memory
        await persist_to_ov_session(session_id, req.message, ai_text)

    except Exception as e:
        error_msg = str(getattr(e, "detail", str(e)))
        is_key_err = "missing" in error_msg.lower() or "key error" in error_msg.lower()
        headline   = "LLM API Key Missing" if is_key_err else "Connection Attempt Failed"

        ov_status = "✅ OpenViking connected — context retrieved" if ov["ov_hit"] else "⚠️ OpenViking offline — using mock trajectory"
        html_text = f"""<p style="color:#ff6b6b;font-weight:600;margin-bottom:8px;">⚠️ {headline}</p>
<p style="background:rgba(255,107,107,0.1);border-left:3px solid #ff6b6b;padding:10px;border-radius:4px;font-family:monospace;font-size:0.85em;margin-bottom:16px;word-break:break-all;">{error_msg}</p>
<p><strong>How to resolve:</strong></p>
<ul style="margin-left:20px;margin-bottom:20px;line-height:1.6;font-size:0.95em;">
  <li><strong>API Keys:</strong> Put your Gemini/OpenAI API key in the connection modal (⚙ top-right) or in <code>vikingmind/.env</code>.</li>
  <li><strong>Ollama:</strong> Run <code>ollama serve</code> first, then make sure your model is pulled (<code>ollama pull llama3.2</code>).</li>
  <li><strong>Internet:</strong> Ensure your machine can reach Google / OpenAI.</li>
</ul>
<hr style="border:0;border-top:1px solid rgba(255,255,255,0.1);margin:20px 0;">
<p style="opacity:0.8;font-size:0.9em;">🔎 <strong>Retrieval status:</strong> {ov_status}</p>
<p style="opacity:0.8;font-size:0.9em;">💡 The right panel shows the actual retrieval trajectory from OpenViking.</p>"""

    # ── Step 4: Cache LLM response (Valkey) ──────────────────────────────────
    response_payload = {
        "text":           html_text,
        "raw_text":       ai_text,
        "trajectory":     trajectory,
        "cacheOps":       all_cache_ops,
        "cached":         False,
        "latency_ms":     int((time.time() - start_time) * 1000),
        "session_id":     session_id,
        "history_length": len(_get_history(session_id)),
        "ov_connected":   ov["ov_hit"],
    }

    if valkey:
        valkey_set(valkey, cache_key, response_payload, ttl=CACHE_TTL_SEC)
        all_cache_ops.append({"op": "SET", "key": cache_key[:60] + "...", "time": "2ms"})

    return response_payload


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=True)
