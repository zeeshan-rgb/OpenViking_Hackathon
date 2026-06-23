# Project Submission Template

# VikingMind

---

## Attendee/Team Details

**Name:** Zeeshan
**GitHub Username:** 
**LinkedIn Profile:** 
**GitHub Project Repository:** 

---

## Problem Statement Selected

```txt
Problem Statement 1 (OpenViking Integration with Valkey Cache)
```

---

## Project Description

VikingMind is a context-aware developer assistant dashboard that demonstrates how AI agents retrieve codebase context via **OpenViking** and optimize query performance using **Valkey** (a high-speed, Redis-compatible key-value cache).

* **What is the project about?** A fully functional gateway assistant that connects a browser-based chat UI to real OpenViking retrieval and real Valkey caching, with support for Gemini, OpenAI, and local Llama (Ollama) models.
* **Who is it for?** AI application developers, system architects, and engineers building autonomous agentic coding assistants.
* **What problem does it solve?** RAG pipelines are often black boxes. VikingMind surfaces exactly how context is retrieved, what queries hit/miss the Valkey cache, and how latency behaves — in real-time.
* **How does it help the user?** Instant visibility into prompt retrieval paths and Valkey cache metrics, allowing developers to debug, profile, and optimize AI context-retrieval pipelines.

---

## Approach

1. **Gateway Architecture:** Built a FastAPI backend (`server.py`) that acts as a proxy between the browser frontend and three services: OpenViking (retrieval), Valkey (caching), and any LLM (Gemini / OpenAI / Ollama/Llama).
2. **Real OpenViking Integration:** Calls `POST /api/v1/search/find` (stateless) and `POST /api/v1/search/search` (session-aware with context memory) on the live OpenViking HTTP server. After each LLM reply, messages are persisted to OpenViking sessions via `POST /api/v1/sessions/{id}/messages/batch`, enabling progressive context enrichment.
3. **Real Valkey Integration:** Three distinct caching layers — full LLM response cache (1hr TTL, provider-scoped), OpenViking retrieval cache (10min TTL), and session hash storage. A live `/api/valkey-metrics` endpoint pulls actual Redis INFO stats (hit rate, latency, key count, memory) every 5 seconds to power the dashboard.
4. **Conversation Memory:** All three LLM providers maintain full conversation history per `session_id`. Ollama uses the proper `/api/chat` messages array (not the stateless `/api/generate`). Session IDs are persisted in `sessionStorage` across page refreshes.
5. **Premium UI:** Three-panel glassmorphism layout with animated retrieval trajectory tree, real-time Valkey metric bars, memory turn counter, and OV context status indicators per message.

---

## Tech Stack and Tools Used

**Frontend:** HTML5, Vanilla CSS (Glassmorphism Design System), Vanilla JavaScript (ES6+)  
**Backend:** Python 3.11+, FastAPI, httpx, redis-py, uvicorn  
**Cache:** Valkey / Redis-compatible (live connection via `redis-py`, real INFO stats)  
**Retrieval:** OpenViking HTTP Server (`/api/v1/search/find`, `/api/v1/search/search`, `/api/v1/sessions`)  
**LLM Providers:** Google Gemini API, OpenAI API, Ollama (local Llama 3.2 / any model)  
**Other Tools:** Antigravity IDE, Git, Docker

---

## Key Features

1. **Real OpenViking RAG:** Calls the actual OpenViking HTTP API for semantic retrieval. Falls back to mock trajectory when OV is offline. Each message shows a green `⚡ OV context` / amber `◌ no OV context` indicator.
2. **Real Valkey Cache Dashboard:** Live metrics pulled from Valkey INFO every 5 seconds — actual hit rate, round-trip latency, total keys, and memory usage. In demo mode, pleasant simulation is shown instead.
3. **Full Conversation Memory:** `session_id` ties all messages together. Each LLM sees the full conversation history. Messages are also persisted to OpenViking's session store so retrieval improves over the conversation. Shows `🧠 N turns in memory` per message.
4. **Multi-LLM Support:** Gemini, OpenAI, and Ollama (Llama) with a single backend — switch via the connection modal. Llama uses the correct multi-turn `/api/chat` endpoint.
5. **Visual Retrieval Trajectory:** Dynamic tree built from real OpenViking `matched_contexts[]` — shows actual `uri`, `score`, and `level` for each retrieved document.
6. **Clear Memory Button:** `🧠` button in topbar clears both the in-memory history and the OpenViking session context.

---

## What is Working?

* ✅ Real OpenViking REST API integration (`/api/v1/search/find` + `/api/v1/search/search`)
* ✅ OpenViking session persistence (`/api/v1/sessions/{id}/messages/batch`)
* ✅ Real Valkey connection with 3-layer caching (response cache, OV retrieval cache, session hashes)
* ✅ Live Valkey metrics dashboard (`GET /api/valkey-metrics` → Redis INFO stats)
* ✅ Conversation memory for Gemini, OpenAI, and Ollama/Llama (all providers)
* ✅ Session ID persisted in `sessionStorage`, synced with OV session store
* ✅ Premium glassmorphism UI with animated trajectory tree and cache log
* ✅ Demo mode (fully simulated) + Live mode (real connections)
* ✅ Graceful fallback when OV or Valkey is offline

---

## What is Still in Progress?

* WebSocket streaming for LLM responses (currently waits for full completion)
* File-drop zone to let users upload files and watch OpenViking index them live
* Persisting conversation history to Valkey so it survives server restarts
* OV session `commit` (memory extraction) after conversation ends

---

## Screenshots or Demo

**Deployed Link:** Running locally at http://127.0.0.1:3000  
**Backend:** http://127.0.0.1:8000 (FastAPI — `uvicorn server:app`)  
**Demo Video Link:**  
**Screenshots:** Check project preview assets `vikingmind_demo_layout.png` and `vikingmind_preview.webp`.

---

## How to Run

```bash
# 1. Start Valkey / Redis
valkey-server   # or: redis-server

# 2. Start OpenViking server (optional — app falls back gracefully)
cd OpenViking && python -m openviking.server.app

# 3. Start Ollama (optional — for local Llama)
ollama serve

# 4. Configure API keys
cd vikingmind && cp .env.example .env   # add GEMINI_API_KEY or OPENAI_API_KEY

# 5. Start the VikingMind backend
pip install fastapi uvicorn httpx redis python-dotenv
uvicorn server:app --host 127.0.0.1 --port 8000 --reload

# 6. Serve the frontend (any static server)
npx serve . -p 3000
```

---

## Challenges Faced

* OpenViking's actual HTTP API differs from simple REST assumptions — required reading the real router source (`/api/v1/search/find`, `/api/v1/sessions/{id}/messages/batch`) to integrate correctly.
* Valkey `INFO` parsing — keyspace stats are returned as formatted strings (`keys=N,expires=M,...`) requiring custom parsing.
* Keeping Ollama multi-turn memory correct: the legacy `/api/generate` endpoint is stateless; had to switch to `/api/chat` with a full `messages[]` array.

---

## Learnings

* OpenViking's `HierarchicalRetriever` does recursive directory-first search with reranking — the trajectory tree reflects actual traversal scores.
* Valkey INFO exposes `keyspace_hits` / `keyspace_misses` counters that calculate real hit rate, not estimates.
* Session-aware search (`/api/v1/search/search` + `session_id`) lets OpenViking bias retrieval toward context referenced in recent messages.

---

## Future Improvements

* Streaming LLM responses via Server-Sent Events for a ChatGPT-style typing effect
* File-drop zone: drag a file → watch OpenViking `add_resource` index it in real-time
* Persist session history in Valkey so VikingMind survives backend restarts
* OpenViking `commit_session` endpoint call after conversation end to extract long-term memories

---

## Final Note

VikingMind demonstrates that developer tool dashboards can be beautiful, functional, and deeply integrated — showing real caching metrics, real retrieval trajectories, and real conversation memory, not just simulations.
