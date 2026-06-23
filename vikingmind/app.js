/* ═══════════════════════════════════════════════════════════
   VikingMind — Application Logic
   ═══════════════════════════════════════════════════════════ */

(function () {
  "use strict";

  // ───────────────────────────────────────────
  // Placeholder Chat Data
  // ───────────────────────────────────────────

  const CHAT_DATA = [
    {
      id: "chat-1",
      title: "OpenViking Architecture Deep Dive",
      preview: "Can you explain how the tiered context loading works with L0/L1/L2 layers?",
      avatar: "◆",
      timestamp: Date.now() - 2 * 60 * 1000, // 2 min ago
      pinned: true,
      messages: []
    },
    {
      id: "chat-2",
      title: "Valkey Cache Optimization",
      preview: "Let's look at the cache hit rate and how to improve embedding lookups",
      avatar: "🔧",
      timestamp: Date.now() - 35 * 60 * 1000, // 35 min ago
      pinned: true,
      messages: []
    },
    {
      id: "chat-3",
      title: "Retrieval Algorithm Debugging",
      preview: "The recursive traversal seems to skip some leaf nodes when depth > 3",
      avatar: "🐛",
      timestamp: Date.now() - 3 * 60 * 60 * 1000, // 3 hours ago
      pinned: false,
      messages: []
    },
    {
      id: "chat-4",
      title: "API Endpoint Documentation",
      preview: "I need help writing the OpenAPI spec for the /retrieve endpoint",
      avatar: "📝",
      timestamp: Date.now() - 6 * 60 * 60 * 1000, // 6 hours ago
      pinned: false,
      messages: []
    },
    {
      id: "chat-5",
      title: "Session Memory Design",
      preview: "How does the self-iterating memory extraction work after each session?",
      avatar: "🧠",
      timestamp: Date.now() - 26 * 60 * 60 * 1000, // Yesterday
      pinned: false,
      messages: []
    },
    {
      id: "chat-6",
      title: "Deployment Pipeline Setup",
      preview: "Setting up Docker compose for the full stack: OV + Valkey + Gateway",
      avatar: "🚀",
      timestamp: Date.now() - 30 * 60 * 60 * 1000, // Yesterday
      pinned: false,
      messages: []
    },
    {
      id: "chat-7",
      title: "Rust RAGFS Performance",
      preview: "Benchmarking the Rust indexer against the Python fallback implementation",
      avatar: "🦀",
      timestamp: Date.now() - 4 * 24 * 60 * 60 * 1000, // 4 days ago
      pinned: false,
      messages: []
    },
    {
      id: "chat-8",
      title: "Web Studio UI Components",
      preview: "Building the React component library for the VikingMind dashboard",
      avatar: "⚛",
      timestamp: Date.now() - 10 * 24 * 60 * 60 * 1000, // 10 days ago
      pinned: false,
      messages: []
    }
  ];

  // ───────────────────────────────────────────
  // Mock Data — AI Responses
  // ───────────────────────────────────────────

  const AI_RESPONSES = {
    "What is OpenViking and how does it work?": {
      text: `<p><strong>OpenViking</strong> is an open-source <strong>Context Database</strong> built specifically for AI Agents. Rather than using flat vector storage like traditional RAG systems, it organizes all context — memories, resources, and skills — into a hierarchical virtual filesystem under the <code>viking://</code> protocol.</p>

<p>Here's how it works at a high level:</p>

<p><strong>1. Filesystem Paradigm:</strong> Every piece of context gets a unique URI, like <code>viking://resources/my_project/docs/api/auth.md</code>. Agents can <code>ls</code>, <code>find</code>, and <code>grep</code> just like developers.</p>

<p><strong>2. Tiered Loading (L0/L1/L2):</strong> Content is automatically processed into 3 layers — a one-line abstract, a structured overview, and full detail — so the agent loads only what it needs.</p>

<p><strong>3. Directory Recursive Retrieval:</strong> Instead of flat vector search, it identifies high-score directories first, then recursively drills down for precise results.</p>

<p><strong>4. Self-Iterating Memory:</strong> After each session, the system automatically extracts user preferences and agent experience into memory directories.</p>

<p>In this VikingMind setup, <strong>Valkey</strong> acts as the high-speed cache layer, storing embeddings and retrieval paths for sub-millisecond response times.</p>`,
      trajectory: {
        name: "viking://",
        score: 1.0,
        children: [
          {
            name: "resources/",
            score: 0.96,
            children: [
              {
                name: "OpenViking/",
                score: 0.94,
                children: [
                  { name: "README.md", score: 0.97, match: true },
                  {
                    name: "docs/",
                    score: 0.91,
                    children: [
                      { name: "architecture.md", score: 0.93, match: true },
                      { name: "retrieval.md", score: 0.88, match: true },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      cacheOps: [
        { op: "HIT", key: "emb:readme-overview", time: "0ms" },
        { op: "HIT", key: "emb:docs/architecture", time: "1ms" },
        { op: "MISS", key: "emb:docs/retrieval-v3", time: "—" },
        { op: "SET", key: "emb:docs/retrieval-v3", time: "4ms" },
        { op: "HIT", key: "traj:q-what-is-ov", time: "0ms" },
      ],
    },

    "Explain the tiered context loading strategy (L0/L1/L2).": {
      text: `<p>OpenViking's <strong>Tiered Context Loading</strong> is a three-layer system designed to minimize token consumption while maximizing retrieval accuracy:</p>

<p><strong>L0 — Abstract (~100 tokens):</strong> A single-sentence summary. Used for quick relevance checks during directory browsing. Think of it as a file's tooltip.</p>

<p><strong>L1 — Overview (~2,000 tokens):</strong> Contains core information, key concepts, and usage scenarios. This is what the agent reads during its planning phase to decide whether to go deeper.</p>

<p><strong>L2 — Details (full content):</strong> The original raw data. Only loaded when the agent truly needs deep information, like reading source code line by line.</p>

<p>Each directory and file in <code>viking://</code> has hidden <code>.abstract</code> and <code>.overview</code> nodes:</p>

<pre><code>viking://resources/my_project/
├── .abstract          # L0 — "Project X: A web framework for..."
├── .overview          # L1 — Key APIs, config schema, dependencies
├── src/
│   ├── .abstract
│   ├── .overview
│   └── main.py        # L2 — Full source code</code></pre>

<p>The result? Agents load <strong>~90% fewer tokens</strong> for most queries, drastically reducing cost and latency. Valkey caches the L0/L1 layers so repeated directory browsing is nearly instant.</p>`,
      trajectory: {
        name: "viking://",
        score: 1.0,
        children: [
          {
            name: "resources/",
            score: 0.92,
            children: [
              {
                name: "OpenViking/",
                score: 0.95,
                children: [
                  {
                    name: "docs/",
                    score: 0.93,
                    children: [
                      { name: "architecture.md", score: 0.96, match: true },
                      { name: "tutorials/quickstart.md", score: 0.78 },
                    ],
                  },
                  { name: "README.md", score: 0.85, match: true },
                ],
              },
            ],
          },
        ],
      },
      cacheOps: [
        { op: "HIT", key: "emb:docs/architecture", time: "1ms" },
        { op: "HIT", key: "l0:resources/OpenViking", time: "0ms" },
        { op: "HIT", key: "l1:docs/architecture", time: "1ms" },
        { op: "SET", key: "traj:q-l0l1l2", time: "2ms" },
      ],
    },

    "How does Valkey cache improve retrieval latency?": {
      text: `<p><strong>Valkey</strong> is a high-performance, open-source key-value store (a community fork of Redis under the Linux Foundation). In VikingMind, it serves as the <strong>high-speed cache layer</strong> between the OpenViking retrieval engine and the LLM.</p>

<p>Here's how it cuts latency:</p>

<p><strong>1. Embedding Cache:</strong> When a file is first indexed, its vector embeddings are computed and stored in Valkey with a TTL. Subsequent queries skip the expensive embedding computation entirely.</p>

<p><strong>2. Retrieval Path Cache:</strong> The directory-recursive retrieval trajectory for common queries is cached. If a similar question is asked again, the system reuses the traversal path.</p>

<p><strong>3. L0/L1 Layer Cache:</strong> The lightweight abstract and overview layers are hot-cached. Directory browsing operations become sub-millisecond.</p>

<p><strong>4. Session Memory Cache:</strong> Recent conversation context and extracted memories are kept in Valkey for instant session resumption.</p>

<p>Performance impact in VikingMind:</p>

<pre><code>Without Valkey:  avg retrieval = 180ms (cold storage + embedding)
With Valkey:     avg retrieval =  0.8ms (cache hit)
                 Cache hit rate ≈ 94%
                 Memory usage  ≈ 28 MB for 1,247 files</code></pre>

<p>Valkey is configured as the <code>"redis"</code> cache provider in <code>ov.conf</code>, using the Redis-compatible protocol. It's a drop-in replacement — no code changes needed.</p>`,
      trajectory: {
        name: "viking://",
        score: 1.0,
        children: [
          {
            name: "resources/",
            score: 0.88,
            children: [
              {
                name: "OpenViking/",
                score: 0.90,
                children: [
                  {
                    name: "src/",
                    score: 0.92,
                    children: [
                      {
                        name: "ragfs/",
                        score: 0.95,
                        children: [
                          { name: "cache_redis.rs", score: 0.98, match: true },
                        ],
                      },
                      {
                        name: "server/",
                        score: 0.72,
                        children: [
                          { name: "config.py", score: 0.80, match: true },
                        ],
                      },
                    ],
                  },
                  { name: "ov.conf", score: 0.86, match: true },
                ],
              },
              {
                name: "valkey-docs/",
                score: 0.93,
                children: [
                  { name: "commands.md", score: 0.91, match: true },
                  { name: "data-types.md", score: 0.77 },
                ],
              },
            ],
          },
        ],
      },
      cacheOps: [
        { op: "HIT", key: "emb:ragfs/cache_redis", time: "0ms" },
        { op: "HIT", key: "emb:valkey-docs/commands", time: "1ms" },
        { op: "HIT", key: "l1:src/ragfs", time: "0ms" },
        { op: "MISS", key: "emb:ov.conf-section-cache", time: "—" },
        { op: "SET", key: "emb:ov.conf-section-cache", time: "3ms" },
        { op: "SET", key: "traj:q-valkey-latency", time: "1ms" },
      ],
    },

    "Show me the directory recursive retrieval algorithm.": {
      text: `<p>OpenViking's <strong>Directory Recursive Retrieval</strong> is a multi-step algorithm that outperforms flat vector search by understanding the hierarchical structure of your knowledge base:</p>

<pre><code>Algorithm: DirectoryRecursiveRetrieval(query)
─────────────────────────────────────────────
1. INTENT ANALYSIS
   → Parse query into multiple retrieval conditions
   → Generate diverse search vectors

2. INITIAL POSITIONING
   → Run vector similarity across all L0 abstracts
   → Identify top-K scoring directories
   → Cache results in Valkey

3. REFINED EXPLORATION (per high-score directory)
   → Load L1 overview of the directory
   → Run secondary vector search within directory scope
   → Update candidate set with scored results

4. RECURSIVE DRILL-DOWN
   → For each subdirectory in candidate set:
      → If score > threshold: recurse into step 3
      → If leaf node: add to final results
   → Depth limit: configurable (default: 4 levels)

5. RESULT AGGREGATION
   → Merge all candidate results
   → Re-rank by combined relevance score
   → Return top-N with full retrieval trajectory</code></pre>

<p>The key insight: <strong>"Lock the high-score directory first, then refine content exploration."</strong> This gives both the best-matching fragments AND the full structural context around them.</p>

<p>The entire traversal path is preserved and visualized — you can see it in the <strong>Retrieval Trajectory</strong> panel on the right. Every directory visited, every score computed, and every cache hit/miss is logged.</p>`,
      trajectory: {
        name: "viking://",
        score: 1.0,
        children: [
          {
            name: "resources/",
            score: 0.94,
            children: [
              {
                name: "OpenViking/",
                score: 0.96,
                children: [
                  {
                    name: "docs/",
                    score: 0.95,
                    children: [
                      { name: "retrieval.md", score: 0.99, match: true },
                      { name: "architecture.md", score: 0.82, match: true },
                    ],
                  },
                  {
                    name: "src/",
                    score: 0.88,
                    children: [
                      {
                        name: "ragfs/",
                        score: 0.91,
                        children: [
                          { name: "retriever.rs", score: 0.95, match: true },
                          { name: "indexer.rs", score: 0.72 },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      cacheOps: [
        { op: "HIT", key: "emb:docs/retrieval", time: "1ms" },
        { op: "HIT", key: "emb:ragfs/retriever", time: "0ms" },
        { op: "HIT", key: "l0:resources/OpenViking", time: "0ms" },
        { op: "HIT", key: "l1:docs", time: "1ms" },
        { op: "HIT", key: "l1:src/ragfs", time: "0ms" },
        { op: "SET", key: "traj:q-recursive-algo", time: "2ms" },
      ],
    },
  };

  // Fallback for any unrecognized question
  const DEFAULT_RESPONSE = {
    text: `<p>That's a great question! Let me search through the indexed codebase using <strong>directory recursive retrieval</strong>.</p>

<p>I traversed the <code>viking://resources/</code> tree, checking L0 abstracts first for relevance, then drilling into the highest-scoring directories. The <strong>Retrieval Trajectory</strong> panel on the right shows exactly which paths I explored.</p>

<p>Based on the indexed documentation and source code in OpenViking's knowledge graph, here's what I found:</p>

<p>The codebase contains detailed implementations across the <code>src/</code> directory, with documentation covering API endpoints, deployment guides, and architectural decisions. The <strong>Valkey cache</strong> accelerated this retrieval — most embedding lookups were cache hits at <strong>&lt;1ms</strong> latency.</p>

<p>Would you like me to drill deeper into any specific file or directory?</p>`,
    trajectory: {
      name: "viking://",
      score: 1.0,
      children: [
        {
          name: "resources/",
          score: 0.85,
          children: [
            {
              name: "OpenViking/",
              score: 0.82,
              children: [
                { name: "docs/", score: 0.78, children: [
                  { name: "architecture.md", score: 0.80, match: true },
                ]},
                { name: "src/", score: 0.75, children: [
                  { name: "server/main.py", score: 0.77, match: true },
                ]},
              ],
            },
          ],
        },
      ],
    },
    cacheOps: [
      { op: "HIT", key: "emb:docs/architecture", time: "1ms" },
      { op: "MISS", key: "emb:custom-query-vec", time: "—" },
      { op: "SET", key: "emb:custom-query-vec", time: "5ms" },
      { op: "HIT", key: "l0:resources/OpenViking", time: "0ms" },
    ],
  };

  // ───────────────────────────────────────────
  // DOM References
  // ───────────────────────────────────────────

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const modal = $("#connection-modal");
  const btnConnect = $("#btn-connect");
  const btnConnectDemo = $("#btn-connect-demo");
  const btnSettings = $("#btn-settings");

  const chatMessages = $("#chat-messages");
  const chatInput = $("#chat-input");
  const btnSend = $("#btn-send");
  const trajectoryPanel = $("#trajectory-panel");
  const cacheLog = $("#cache-log");

  // Sidebar elements
  const sidebarChats = $("#sidebar-chats");
  const sidebarOverlay = $("#sidebar-overlay");
  const btnSidebarToggle = $("#btn-sidebar-toggle");
  const btnNewChat = $("#btn-new-chat");
  const chatListEl = $("#chat-list");
  const chatSearchInput = $("#chat-search");

  // Theme toggle
  const btnTheme = $("#btn-theme");

  // ───────────────────────────────────────────
  // State
  // ───────────────────────────────────────────

  let isWelcomeVisible = true;
  let messageCount = 0;
  let activeChatId = "chat-1";
  let isDarkTheme = true;
  let cacheStats = {
    hitRate: 94.2,
    latency: 0.8,
    keys: 1247,
    memory: 28.4,
  };

  // Session ID
  let sessionId = sessionStorage.getItem("vikingmind_session_id");
  if (!sessionId) {
    sessionId = "sess_" + Math.random().toString(36).slice(2, 11) + "_" + Date.now();
    sessionStorage.setItem("vikingmind_session_id", sessionId);
  }

  // Connection configurations
  let config = {
    isDemoMode: true,
    llmProvider: "gemini",
    llmKey: "",
    llmModel: "",
    openVikingUrl: "http://127.0.0.1:1933",
    valkeyHost: "127.0.0.1",
    valkeyPort: "6379"
  };

  // ───────────────────────────────────────────
  // Init
  // ───────────────────────────────────────────

  function init() {
    renderChatList();
    bindEvents();
    loadTheme();
    modal.style.display = "flex";
  }

  // ───────────────────────────────────────────
  // Theme Toggle
  // ───────────────────────────────────────────

  function loadTheme() {
    const saved = localStorage.getItem("vikingmind_theme");
    if (saved === "light") {
      isDarkTheme = false;
    } else {
      isDarkTheme = true;
    }
    applyTheme();
  }

  function toggleTheme() {
    isDarkTheme = !isDarkTheme;
    localStorage.setItem("vikingmind_theme", isDarkTheme ? "dark" : "light");
    applyTheme();
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", isDarkTheme ? "dark" : "light");
    // Toggle icon visibility
    const moonIcon = $("#theme-icon-moon");
    const sunIcon = $("#theme-icon-sun");
    if (moonIcon && sunIcon) {
      moonIcon.style.display = isDarkTheme ? "block" : "none";
      sunIcon.style.display = isDarkTheme ? "none" : "block";
    }
  }

  // ───────────────────────────────────────────
  // Recent Chats Sidebar
  // ───────────────────────────────────────────

  function formatRelativeTime(timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days}d ago`;
    return new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function getChatGroup(timestamp) {
    const now = new Date();
    const date = new Date(timestamp);
    const diffDays = Math.floor((now - date) / 86400000);
    const isToday = now.toDateString() === date.toDateString();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday = yesterday.toDateString() === date.toDateString();

    if (isToday) return "Today";
    if (isYesterday) return "Yesterday";
    if (diffDays <= 7) return "Last 7 Days";
    return "Older";
  }

  function renderChatList(filter = "") {
    chatListEl.innerHTML = "";

    const filtered = CHAT_DATA.filter(chat =>
      !filter || chat.title.toLowerCase().includes(filter.toLowerCase()) ||
      chat.preview.toLowerCase().includes(filter.toLowerCase())
    );

    // Separate pinned
    const pinned = filtered.filter(c => c.pinned);
    const unpinned = filtered.filter(c => !c.pinned);

    // Render pinned section
    if (pinned.length > 0) {
      const label = document.createElement("div");
      label.className = "chat-section-label";
      label.textContent = "Pinned";
      chatListEl.appendChild(label);
      pinned.forEach(chat => chatListEl.appendChild(createChatItem(chat)));
    }

    // Group unpinned by date
    const groups = {};
    unpinned.forEach(chat => {
      const group = getChatGroup(chat.timestamp);
      if (!groups[group]) groups[group] = [];
      groups[group].push(chat);
    });

    const groupOrder = ["Today", "Yesterday", "Last 7 Days", "Older"];
    groupOrder.forEach(groupName => {
      if (groups[groupName] && groups[groupName].length > 0) {
        const label = document.createElement("div");
        label.className = "chat-section-label";
        label.textContent = groupName;
        chatListEl.appendChild(label);
        groups[groupName].forEach(chat => chatListEl.appendChild(createChatItem(chat)));
      }
    });
  }

  function createChatItem(chat) {
    const item = document.createElement("div");
    item.className = `chat-item${chat.id === activeChatId ? " active" : ""}${chat.pinned ? " pinned" : ""}`;
    item.dataset.chatId = chat.id;

    item.innerHTML = `
      <div class="chat-item-avatar">${chat.avatar}</div>
      <div class="chat-item-content">
        <div class="chat-item-top">
          <span class="chat-item-title">${chat.title}</span>
          <span class="chat-item-time">${formatRelativeTime(chat.timestamp)}</span>
        </div>
        <div class="chat-item-preview">${chat.preview}</div>
      </div>
    `;

    item.addEventListener("click", () => {
      activeChatId = chat.id;
      renderChatList(chatSearchInput.value);
      loadChat(chat);
      closeMobileSidebar();
    });

    return item;
  }

  function loadChat(chat) {
    // Clear chat area and show welcome or restore messages
    chatMessages.innerHTML = "";
    isWelcomeVisible = false;
    messageCount = 0;

    // Show a simple loaded state
    const notice = document.createElement("div");
    notice.className = "welcome-hero";
    notice.innerHTML = `
      <div class="welcome-icon-ring">
        <div class="welcome-icon">${chat.avatar}</div>
      </div>
      <h1>${chat.title}</h1>
      <p class="welcome-sub">Continue your conversation or ask a new question.</p>
      <div class="quick-actions">
        <button class="quick-btn" data-question="What is OpenViking and how does it work?">What is OpenViking?</button>
        <button class="quick-btn" data-question="How does Valkey cache improve retrieval latency?">Valkey cache benefits</button>
      </div>
    `;
    chatMessages.appendChild(notice);
    isWelcomeVisible = true;

    // Re-bind quick action buttons in the new content
    notice.querySelectorAll(".quick-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-question");
        chatInput.value = q;
        sendMessage(q);
      });
    });
  }

  function startNewChat() {
    // Generate a new chat
    const newId = "chat-new-" + Date.now();
    const newChat = {
      id: newId,
      title: "New Conversation",
      preview: "Start a fresh chat with VikingMind",
      avatar: "✨",
      timestamp: Date.now(),
      pinned: false,
      messages: []
    };
    CHAT_DATA.unshift(newChat);
    activeChatId = newId;
    renderChatList();

    // Reset chat area to welcome
    chatMessages.innerHTML = "";
    const hero = document.createElement("div");
    hero.className = "welcome-hero";
    hero.innerHTML = `
      <div class="welcome-icon-ring">
        <div class="welcome-icon">◆</div>
      </div>
      <h1>Welcome to VikingMind</h1>
      <p>Your context-aware developer assistant powered by <strong>OpenViking</strong> and <strong>Valkey</strong>.</p>
      <p class="welcome-sub">Ask questions about your codebase, explore files, and watch the AI traverse your project's knowledge graph in real-time.</p>
      <div class="quick-actions">
        <button class="quick-btn" data-question="What is OpenViking and how does it work?">What is OpenViking?</button>
        <button class="quick-btn" data-question="Explain the tiered context loading strategy (L0/L1/L2).">Explain L0/L1/L2 layers</button>
        <button class="quick-btn" data-question="How does Valkey cache improve retrieval latency?">Valkey cache benefits</button>
        <button class="quick-btn" data-question="Show me the directory recursive retrieval algorithm.">Recursive retrieval</button>
      </div>
    `;
    chatMessages.appendChild(hero);
    isWelcomeVisible = true;
    messageCount = 0;

    // Re-bind quick action buttons
    hero.querySelectorAll(".quick-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-question");
        chatInput.value = q;
        sendMessage(q);
      });
    });

    closeMobileSidebar();
  }

  // ───────────────────────────────────────────
  // Mobile Sidebar
  // ───────────────────────────────────────────

  function openMobileSidebar() {
    sidebarChats.classList.add("open");
    sidebarOverlay.classList.add("visible");
  }

  function closeMobileSidebar() {
    sidebarChats.classList.remove("open");
    sidebarOverlay.classList.remove("visible");
  }

  // ───────────────────────────────────────────
  // Connection Modal
  // ───────────────────────────────────────────

  function connectDemoMode() {
    config.isDemoMode = true;
    modal.style.display = "none";
    showToast("Connected in Demo Mode — using simulated OpenViking + Valkey", "success");
  }

  function connectLive() {
    config.isDemoMode = false;
    config.openVikingUrl = $("#input-ov-url").value;
    config.llmProvider = $("#input-llm-provider").value;
    config.llmKey = $("#input-llm-key").value;
    config.llmModel = $("#input-llm-model").value;
    config.valkeyHost = $("#input-valkey-host").value;
    config.valkeyPort = $("#input-valkey-port").value;
    
    modal.style.display = "none";
    showToast(`Connecting via ${config.llmProvider.toUpperCase()}...`, "info");
    
    const providerLabel = $("#llm-provider-label");
    providerLabel.textContent = config.llmProvider.toUpperCase();
    
    // Check backend connection status
    fetch("http://127.0.0.1:8000/api/status")
      .then(res => res.json())
      .then(status => {
        const pillOv = $("#pill-ov");
        const pillValkey = $("#pill-valkey");
        const pillLlm = $("#pill-llm");
        
        pillLlm.className = "status-pill connected";
        
        if (status.openviking_connected) {
          pillOv.className = "status-pill connected";
        } else {
          pillOv.className = "status-pill disconnected";
          showToast("Warning: OpenViking server seems offline. Using mock trajectory.", "info");
        }
        
        if (status.valkey_connected) {
          pillValkey.className = "status-pill connected";
          showToast("Connected to live Valkey cache successfully!", "success");
        } else {
          pillValkey.className = "status-pill disconnected";
          showToast("Warning: Valkey cache is offline. Memory caching disabled.", "info");
        }
      })
      .catch(err => {
        showToast("Gateway backend (server.py) is offline. Start it on port 8000.", "error");
        $("#pill-ov").className = "status-pill disconnected";
        $("#pill-valkey").className = "status-pill disconnected";
        $("#pill-llm").className = "status-pill disconnected";
      });
  }

  // ───────────────────────────────────────────
  // Chat
  // ───────────────────────────────────────────

  function sendMessage(text) {
    if (!text.trim()) return;

    // Remove welcome if first message
    if (isWelcomeVisible) {
      const hero = $(".welcome-hero");
      if (hero) {
        hero.style.opacity = "0";
        hero.style.transform = "translateY(-20px)";
        hero.style.transition = "all 0.3s ease";
        setTimeout(() => hero.remove(), 300);
      }
      isWelcomeVisible = false;
    }

    // Update active chat preview
    const activeChat = CHAT_DATA.find(c => c.id === activeChatId);
    if (activeChat) {
      activeChat.preview = text;
      activeChat.timestamp = Date.now();
      renderChatList(chatSearchInput.value);
    }

    // Add user message
    appendMessage("user", text);
    chatInput.value = "";
    chatInput.style.height = "auto";

    // Show typing indicator
    const typing = showTypingIndicator();

    // Live Mode Fetch
    if (!config.isDemoMode) {
      fetch("http://127.0.0.1:8000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          llm_provider: config.llmProvider,
          api_key: config.llmKey,
          model: config.llmModel,
          session_id: sessionId
        })
      })
      .then(res => {
        if (!res.ok) {
          return res.json().then(err => { throw new Error(err.detail || "API Error") });
        }
        return res.json();
      })
      .then(responseData => {
        typing.remove();
        if (responseData.session_id) {
          sessionId = responseData.session_id;
          sessionStorage.setItem("vikingmind_session_id", sessionId);
        }
        appendMessage("assistant", responseData.text, responseData);
        if (responseData.trajectory) {
          updateTrajectory(responseData.trajectory);
        }
        if (responseData.cacheOps) {
          updateCacheLog(responseData.cacheOps);
        }
        if (responseData.latency_ms !== undefined) {
          cacheStats.latency = responseData.latency_ms;
        }
        if (responseData.history_length !== undefined) {
          updateMemoryIndicator(responseData.history_length);
        }
        bumpCacheStats();
        scrollToBottom();
      })
      .catch(err => {
        typing.remove();
        appendMessage("assistant", `<p class="error-msg" style="color: #ff6b6b;"><strong>Error calling backend:</strong> ${err.message}</p>`);
        scrollToBottom();
      });
      return;
    }

    // Simulate AI response with delay
    let responseData = AI_RESPONSES[text];
    if (!responseData) {
      const lowerText = text.trim().toLowerCase();
      if (lowerText === "hi" || lowerText === "hello" || lowerText === "hey" || lowerText === "greetings") {
        responseData = {
          text: `<p>Hello! I am VikingMind, your context-aware developer assistant powered by OpenViking and Valkey. How can I help you navigate your codebase today?</p>
<p>You can ask me questions about your codebase, or click one of the <strong>Quick Actions</strong> above to see how OpenViking retrieval and Valkey caching works in real time.</p>`,
          trajectory: {
            name: "viking://",
            score: 1.0,
            children: [
              {
                name: "user/developer-01/",
                score: 0.95,
                children: [
                  { name: "memories/preferences", score: 0.90, match: true }
                ]
              }
            ]
          },
          cacheOps: [
            { op: "HIT", key: "session:user-profile", time: "0ms" }
          ]
        };
      } else {
        responseData = DEFAULT_RESPONSE;
      }
    }
    const delay = 1200 + Math.random() * 800;

    setTimeout(() => {
      typing.remove();
      appendMessage("assistant", responseData.text, responseData);
      updateTrajectory(responseData.trajectory);
      updateCacheLog(responseData.cacheOps);
      bumpCacheStats();
      scrollToBottom();
    }, delay);
  }

  function appendMessage(role, html, data) {
    messageCount++;
    const msg = document.createElement("div");
    msg.className = `message ${role}`;

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.textContent = role === "user" ? "U" : "◆";

    const body = document.createElement("div");
    body.className = "msg-body";
    body.innerHTML = html;

    if (role === "assistant" && data) {
      const meta = document.createElement("div");
      meta.className = "msg-meta";

      const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const histLen = data.history_length !== undefined ? data.history_length : null;
      const memLabel = histLen !== null
        ? `<span title="Messages in memory">🧠 ${Math.floor(histLen / 2)} turn${Math.floor(histLen / 2) !== 1 ? "s" : ""} in memory</span><span>·</span>`
        : "";
      const ovLabel = data.ov_connected
        ? `<span style="color:#10b981;" title="OpenViking retrieved context">⚡ OV context</span><span>·</span>`
        : `<span style="color:#f59e0b;" title="OpenViking offline — no context retrieved">◌ no OV context</span><span>·</span>`;
      meta.innerHTML = `
        <span>${timeStr}</span>
        ${data.ov_connected !== undefined ? ovLabel : ""}
        ${memLabel}
        <span>${data.cacheOps ? data.cacheOps.length : 0} cache ops</span>
      `;
      body.appendChild(meta);
    }

    msg.appendChild(avatar);
    msg.appendChild(body);
    chatMessages.appendChild(msg);
    scrollToBottom();
  }

  function showTypingIndicator() {
    const typing = document.createElement("div");
    typing.className = "typing-indicator";

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.style.background = "var(--accent-gradient)";
    avatar.style.color = "white";
    avatar.textContent = "◆";

    const dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.innerHTML = `<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>`;

    typing.appendChild(avatar);
    typing.appendChild(dots);
    chatMessages.appendChild(typing);
    scrollToBottom();
    return typing;
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      chatMessages.scrollTop = chatMessages.scrollHeight;
    });
  }

  // ───────────────────────────────────────────
  // Retrieval Trajectory
  // ───────────────────────────────────────────

  function updateTrajectory(tree) {
    trajectoryPanel.innerHTML = "";
    if (!tree) return;
    renderTrajectoryNode(tree, trajectoryPanel, 0);
  }

  function renderTrajectoryNode(node, parentEl, depth) {
    const wrapper = document.createElement("div");
    wrapper.className = "traj-node";
    wrapper.style.animationDelay = `${depth * 0.1}s`;

    const header = document.createElement("div");
    header.className = node.match ? "traj-match" : "traj-node-header";

    const icon = document.createElement("span");
    icon.className = "traj-icon";
    icon.textContent = node.match ? "✦" : node.children ? "📂" : "📄";

    const name = document.createElement("span");
    name.className = "traj-name";
    name.textContent = node.name;

    const score = document.createElement("span");
    score.className = `traj-score ${node.score >= 0.9 ? "high" : node.score >= 0.75 ? "medium" : "low"}`;
    score.textContent = (node.score * 100).toFixed(0) + "%";

    header.appendChild(icon);
    header.appendChild(name);
    header.appendChild(score);
    wrapper.appendChild(header);

    if (node.children) {
      const childContainer = document.createElement("div");
      childContainer.className = "traj-children";
      node.children.forEach((child) => renderTrajectoryNode(child, childContainer, depth + 1));
      wrapper.appendChild(childContainer);
    }

    parentEl.appendChild(wrapper);
  }

  // ───────────────────────────────────────────
  // Cache Operations
  // ───────────────────────────────────────────

  function updateCacheLog(ops) {
    if (!ops) return;
    cacheLog.innerHTML = "";
    ops.forEach((op, i) => {
      const entry = document.createElement("div");
      entry.className = `cache-entry ${op.op.toLowerCase()}`;
      entry.style.animationDelay = `${i * 0.08}s`;
      entry.innerHTML = `
        <span class="cache-op">${op.op}</span>
        <span class="cache-key">${op.key}</span>
        <span class="cache-time">${op.time}</span>
      `;
      cacheLog.appendChild(entry);
    });
  }

  function bumpCacheStats() {
    cacheStats.hitRate = Math.min(99.9, cacheStats.hitRate + (Math.random() * 0.8 - 0.2));
    cacheStats.latency = Math.max(0.1, cacheStats.latency + (Math.random() * 0.3 - 0.15));
    cacheStats.keys += Math.floor(Math.random() * 12) + 1;
    cacheStats.memory = cacheStats.memory + (Math.random() * 0.5);

    animateMetric("metric-hit-rate", cacheStats.hitRate.toFixed(1) + "%");
    animateMetric("metric-latency", cacheStats.latency.toFixed(1) + "ms");
    animateMetric("metric-keys", cacheStats.keys.toLocaleString());
    animateMetric("metric-memory", cacheStats.memory.toFixed(1) + " MB");

    $("#bar-hit-rate").style.width = cacheStats.hitRate + "%";
    $("#bar-latency").style.width = Math.min(100, cacheStats.latency * 10) + "%";
    $("#bar-keys").style.width = Math.min(100, (cacheStats.keys / 2000) * 100) + "%";
    $("#bar-memory").style.width = Math.min(100, (cacheStats.memory / 80) * 100) + "%";
  }

  function animateMetric(id, newValue) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.transform = "scale(1.1)";
    el.style.color = "var(--text-accent)";
    el.textContent = newValue;
    setTimeout(() => {
      el.style.transform = "scale(1)";
      el.style.color = "";
      el.style.transition = "all 0.3s ease";
    }, 200);
  }

  // ───────────────────────────────────────────
  // Toast Notifications
  // ───────────────────────────────────────────

  function showToast(message, type = "info") {
    const container = $("#toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;

    const icons = { success: "✓", error: "✗", info: "ℹ" };
    toast.innerHTML = `<span>${icons[type] || "ℹ"}</span> ${message}`;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(24px)";
      toast.style.transition = "all 0.3s ease";
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // ───────────────────────────────────────────
  // Event Bindings
  // ───────────────────────────────────────────

  function bindEvents() {
    // Connection modal
    btnConnectDemo.addEventListener("click", connectDemoMode);
    btnConnect.addEventListener("click", connectLive);

    // Settings reopens modal
    btnSettings.addEventListener("click", () => {
      modal.style.display = "flex";
    });

    // Clear memory button
    const btnClearMemory = $("#btn-clear-memory");
    if (btnClearMemory) {
      btnClearMemory.addEventListener("click", clearConversationMemory);
    }

    // Theme toggle
    if (btnTheme) {
      btnTheme.addEventListener("click", toggleTheme);
    }

    // Send message
    btnSend.addEventListener("click", () => sendMessage(chatInput.value));

    chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage(chatInput.value);
      }
    });

    // Auto-resize textarea
    chatInput.addEventListener("input", () => {
      chatInput.style.height = "auto";
      chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + "px";
    });

    // Quick action buttons (initial ones in the DOM)
    $$(".quick-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-question");
        chatInput.value = q;
        sendMessage(q);
      });
    });

    // New Chat button
    btnNewChat.addEventListener("click", startNewChat);

    // Chat search
    chatSearchInput.addEventListener("input", () => {
      renderChatList(chatSearchInput.value);
    });

    // Mobile sidebar toggle
    btnSidebarToggle.addEventListener("click", () => {
      if (sidebarChats.classList.contains("open")) {
        closeMobileSidebar();
      } else {
        openMobileSidebar();
      }
    });

    // Close sidebar when clicking overlay
    sidebarOverlay.addEventListener("click", closeMobileSidebar);

    // Right sidebar collapse
    const btnCollapseRight = $("#btn-collapse-right");
    if (btnCollapseRight) {
      btnCollapseRight.addEventListener("click", () => {
        const sb = $("#sidebar-right");
        sb.style.display = sb.style.display === "none" ? "" : "none";
      });
    }
  }

  // ── Clear conversation memory ────────────────────────────────────────────────
  function clearConversationMemory() {
    if (config.isDemoMode) {
      showToast("Memory cleared (Demo Mode — no server state to clear)", "info");
      return;
    }
    fetch("http://127.0.0.1:8000/api/clear-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId })
    })
    .then(res => res.json())
    .then(() => {
      showToast("🧠 Conversation memory cleared — fresh context started", "success");
      updateMemoryIndicator(0);
    })
    .catch(() => showToast("Failed to clear memory (is the backend running?)", "error"));
  }

  // ── Memory depth indicator ───────────────────────────────────────────────────
  function updateMemoryIndicator(historyLength) {
    const indicator = $("#memory-indicator");
    if (!indicator) return;
    const turns = Math.floor(historyLength / 2);
    indicator.textContent = `🧠 ${turns} turn${turns !== 1 ? "s" : ""}`;
    indicator.title = `${historyLength} messages in conversation memory`;
    indicator.style.display = turns > 0 ? "" : "none";
  }

  // ───────────────────────────────────────────
  // Simulated live cache activity
  // ───────────────────────────────────────────

  const cacheKeyPool = [
    "emb:ragfs:docs/api", "emb:ragfs:src/main", "l0:resources/OV",
    "l1:docs/retrieval", "traj:q-cache-hit", "emb:bot/chat",
    "l0:user/dev-01", "emb:valkey-docs/cmds", "l1:src/ragfs",
    "traj:q-session-mem", "emb:web-studio/main", "l0:docs/tutorials",
  ];

  function simulateCacheActivity() {
    const ops = ["HIT", "HIT", "HIT", "HIT", "MISS", "SET"];
    const op = ops[Math.floor(Math.random() * ops.length)];
    const key = cacheKeyPool[Math.floor(Math.random() * cacheKeyPool.length)];
    const time = op === "MISS" ? "—" : Math.floor(Math.random() * 4) + "ms";

    const entry = document.createElement("div");
    entry.className = `cache-entry ${op.toLowerCase()}`;
    entry.innerHTML = `
      <span class="cache-op">${op}</span>
      <span class="cache-key">${key}</span>
      <span class="cache-time">${time}</span>
    `;

    while (cacheLog.children.length >= 8) {
      cacheLog.removeChild(cacheLog.lastChild);
    }
    cacheLog.insertBefore(entry, cacheLog.firstChild);
  }

  // ── Live Valkey metrics polling ───────────────────────────────────────────────────
  function pollValkeyMetrics() {
    if (config.isDemoMode) {
      simulateCacheActivity();
      cacheStats.hitRate = Math.min(99.9, Math.max(88, cacheStats.hitRate + (Math.random() * 0.4 - 0.15)));
      cacheStats.latency = Math.max(0.1, cacheStats.latency + (Math.random() * 0.2 - 0.1));
      animateMetric("metric-hit-rate", cacheStats.hitRate.toFixed(1) + "%");
      animateMetric("metric-latency", cacheStats.latency.toFixed(1) + "ms");
      $("#bar-hit-rate").style.width = cacheStats.hitRate + "%";
      $("#bar-latency").style.width = Math.min(100, cacheStats.latency * 10) + "%";
      return;
    }

    fetch("http://127.0.0.1:8000/api/valkey-metrics")
      .then(r => r.json())
      .then(data => {
        if (!data.connected) return;

        cacheStats.hitRate  = data.hit_rate  ?? cacheStats.hitRate;
        cacheStats.latency  = data.latency_ms ?? cacheStats.latency;
        cacheStats.keys     = data.total_keys  ?? cacheStats.keys;
        cacheStats.memory   = data.memory_mb   ?? cacheStats.memory;

        animateMetric("metric-hit-rate", cacheStats.hitRate.toFixed(1) + "%");
        animateMetric("metric-latency",  cacheStats.latency.toFixed(2) + "ms");
        animateMetric("metric-keys",     cacheStats.keys.toLocaleString());
        animateMetric("metric-memory",   cacheStats.memory.toFixed(1) + " MB");

        $("#bar-hit-rate").style.width = cacheStats.hitRate + "%";
        $("#bar-latency").style.width  = Math.min(100, cacheStats.latency * 20) + "%";
        $("#bar-keys").style.width     = Math.min(100, (cacheStats.keys / 2000) * 100) + "%";
        $("#bar-memory").style.width   = Math.min(100, (cacheStats.memory / 80) * 100) + "%";

        const entry = document.createElement("div");
        entry.className = "cache-entry hit";
        entry.innerHTML = `
          <span class="cache-op">PING</span>
          <span class="cache-key">valkey:health-check</span>
          <span class="cache-time">${data.latency_ms.toFixed(2)}ms</span>
        `;
        while (cacheLog.children.length >= 8) cacheLog.removeChild(cacheLog.lastChild);
        cacheLog.insertBefore(entry, cacheLog.firstChild);
      })
      .catch(() => {
        const entry = document.createElement("div");
        entry.className = "cache-entry miss";
        entry.innerHTML = `<span class="cache-op">MISS</span><span class="cache-key">valkey:offline</span><span class="cache-time">—</span>`;
        while (cacheLog.children.length >= 8) cacheLog.removeChild(cacheLog.lastChild);
        cacheLog.insertBefore(entry, cacheLog.firstChild);
      });
  }

  // Poll every 5 seconds
  setInterval(pollValkeyMetrics, 5000);
  setInterval(() => { if (config.isDemoMode) simulateCacheActivity(); }, 3000);

  // ───────────────────────────────────────────
  // Boot
  // ───────────────────────────────────────────

  document.addEventListener("DOMContentLoaded", init);
})();
