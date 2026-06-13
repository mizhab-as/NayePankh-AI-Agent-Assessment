// app.js
// Application orchestrator that ties the HTML structures to the db, tools, agent engine, and workflows.

import "./style.css";
import { db } from "./mockDb.js";
import { agentEngine } from "./agentEngine.js";
import { PRECONFIGURED_WORKFLOWS, workflowExecutor } from "./workflowDesigner.js";

// Global Application State
const state = {
  currentView: "playground", // playground, workflows, registry, database, settings
  selectedAgentId: "volunteer-matcher",
  selectedWorkflowId: "donation-drive-launch",
  dbActiveTab: "volunteers", // volunteers, donations, campaigns, outreach, memories
  chatThreads: {}, // chat history per agent: { [agentId]: [ { sender: 'user'|'agent', text: '...' } ] }
  apiKey: localStorage.getItem("np_gemini_api_key") || "",
  isProcessing: false,
  logCount: 0
};

// Initialize App
document.addEventListener("DOMContentLoaded", () => {
  initApp();
});

function initApp() {
  // Load saved API key
  state.apiKey = localStorage.getItem("np_gemini_api_key") || "";
  updateEngineStatus();
  updateHeaderStats();

  // Setup navigation
  const navItems = document.querySelectorAll(".nav-item");
  navItems.forEach(item => {
    item.addEventListener("click", (e) => {
      const view = e.currentTarget.getAttribute("data-view");
      switchView(view);
      
      // Update active nav style
      navItems.forEach(nav => nav.classList.remove("active"));
      e.currentTarget.classList.add("active");
    });
  });

  // Setup console panel toggles
  const consoleHeader = document.getElementById("console-header-toggle");
  const consolePane = document.getElementById("console-pane");
  const toggleBtn = document.getElementById("toggle-console-btn");
  const mainPane = document.querySelector(".view-content");

  consoleHeader.addEventListener("click", (e) => {
    // Avoid collapse when clicking control buttons directly
    if (e.target.closest(".console-controls")) return;
    
    if (consolePane.classList.contains("collapsed")) {
      consolePane.classList.remove("collapsed");
      consolePane.classList.add("expanded");
      toggleBtn.textContent = "▼ Collapse";
      mainPane.classList.add("console-open");
    } else {
      consolePane.classList.remove("expanded");
      consolePane.classList.add("collapsed");
      toggleBtn.textContent = "▲ Expand";
      mainPane.classList.remove("console-open");
    }
  });

  document.getElementById("clear-console-btn").addEventListener("click", () => {
    const logsContainer = document.getElementById("console-logs-container");
    logsContainer.innerHTML = `<div class="console-placeholder">Console cleared. Waiting for agent activity...</div>`;
    state.logCount = 0;
    updateLogCountBadge();
  });

  document.getElementById("reset-db-btn").addEventListener("click", () => {
    if (confirm("Are you sure you want to reset the mock databases and clear all agent memories?")) {
      db.resetDatabase();
      alert("Database reset successfully.");
      updateHeaderStats();
      if (state.currentView === "database") {
        renderDatabaseView();
      }
    }
  });

  // Connect Agent Engine Logs Callback
  agentEngine.setLogsCallback((logEntry) => {
    appendConsoleLog(logEntry);
  });

  // Listen to DB updates to refresh stats
  window.addEventListener("db-updated", () => {
    updateHeaderStats();
  });

  // Listen to custom agent updates
  window.addEventListener("agents-updated", () => {
    if (state.currentView === "playground") {
      renderPlaygroundView();
    } else if (state.currentView === "registry") {
      renderRegistryView();
    }
  });

  // Load Initial View
  switchView("playground");
}

// Update UI engine status label
function updateEngineStatus() {
  const dot = document.getElementById("engine-status-dot");
  const text = document.getElementById("engine-status-text");
  if (state.apiKey && state.apiKey.trim() !== "") {
    dot.className = "status-dot online";
    text.textContent = "Live Gemini Mode";
  } else {
    dot.className = "status-dot online"; // Keep it green for nice look
    text.textContent = "Simulation Mode";
  }
}

// Calculate total statistics for header badges
function updateHeaderStats() {
  const donations = db.getDonations();
  const volunteers = db.getVolunteers();
  const totalRaised = donations.reduce((sum, d) => sum + d.amount, 0);

  document.getElementById("quick-total-donations").textContent = `₹${totalRaised.toLocaleString()}`;
  document.getElementById("quick-total-volunteers").textContent = volunteers.length.toString();
}

// Switch and Render Views
function switchView(viewName) {
  state.currentView = viewName;
  const container = document.getElementById("active-view-container");
  
  // Clear previous page
  container.innerHTML = "";
  
  const title = document.getElementById("view-title");
  const subtitle = document.getElementById("view-subtitle");

  switch (viewName) {
    case "playground":
      title.textContent = "Agent Playground";
      subtitle.textContent = "Chat and execute tasks with individual AI agents using custom tools.";
      renderPlaygroundView();
      break;
    case "workflows":
      title.textContent = "Multi-Agent Workflows";
      subtitle.textContent = "Design and execute sequential pipelines passing tasks between multiple specialist agents.";
      renderWorkflowsView();
      break;
    case "registry":
      title.textContent = "Agent Registry";
      subtitle.textContent = "Inspect built-in agents or configure custom agents with targeted goals and tools.";
      renderRegistryView();
      break;
    case "database":
      title.textContent = "Database & Logs";
      subtitle.textContent = "Monitor the mock NGO volunteer registries, donation sheets, agent memories, and emails.";
      renderDatabaseView();
      break;
    case "settings":
      title.textContent = "Settings & Config";
      subtitle.textContent = "Add a Gemini API Key to enable real LLM responses or reset database configurations.";
      renderSettingsView();
      break;
  }
}

// --- VIEW RENDERING ENGINE ---

// 1. PLAYGROUND VIEW
function renderPlaygroundView() {
  const container = document.getElementById("active-view-container");
  
  const grid = document.createElement("div");
  grid.className = "playground-grid";
  
  // Left side: Agent selection list
  const listCard = document.createElement("div");
  listCard.className = "selection-list-card";
  listCard.innerHTML = `<h3>Available Agents</h3>`;
  
  const listContainer = document.createElement("div");
  listContainer.className = "agent-selector-list";
  
  const agents = agentEngine.getAgents();
  
  agents.forEach(agent => {
    const btn = document.createElement("button");
    btn.className = `agent-select-item ${agent.id === state.selectedAgentId ? "selected" : ""}`;
    btn.innerHTML = `
      <div class="avatar">${agent.avatar || "🤖"}</div>
      <div class="details">
        <h4>${agent.name}</h4>
        <p>${agent.role}</p>
      </div>
    `;
    btn.addEventListener("click", () => {
      state.selectedAgentId = agent.id;
      // Re-highlight select item
      document.querySelectorAll(".agent-select-item").forEach(item => item.classList.remove("selected"));
      btn.classList.add("selected");
      renderChatWorkspace();
    });
    listContainer.appendChild(btn);
  });
  
  listCard.appendChild(listContainer);
  grid.appendChild(listCard);
  
  // Right side: Chat workspace card
  const chatCard = document.createElement("div");
  chatCard.className = "chat-workspace-card";
  chatCard.id = "chat-workspace-container";
  grid.appendChild(chatCard);
  
  container.appendChild(grid);
  
  // Initial draw of chat thread
  renderChatWorkspace();
}

function renderChatWorkspace() {
  const workspace = document.getElementById("chat-workspace-container");
  if (!workspace) return;
  
  const agents = agentEngine.getAgents();
  const agent = agents.find(a => a.id === state.selectedAgentId);
  
  if (!agent) {
    workspace.innerHTML = `<div class="chat-placeholder"><div class="icon">🤖</div><h3>No Agent Selected</h3></div>`;
    return;
  }
  
  // Init thread list if empty
  if (!state.chatThreads[agent.id]) {
    state.chatThreads[agent.id] = [];
  }
  
  const thread = state.chatThreads[agent.id];
  
  // Header
  const chatHeader = `
    <div class="chat-header">
      <div class="chat-header-agent-details">
        <span class="avatar">${agent.avatar || "🤖"}</span>
        <div>
          <h3>${agent.name}</h3>
          <p>${agent.role}</p>
        </div>
      </div>
      <div class="chat-header-actions">
        <button id="clear-chat-btn" class="btn-secondary">Clear Chat</button>
      </div>
    </div>
  `;
  
  // Chat Feed
  const chatFeed = document.createElement("div");
  chatFeed.className = "chat-messages";
  chatFeed.id = "chat-feed-box";
  
  if (thread.length === 0) {
    chatFeed.innerHTML = `
      <div class="chat-placeholder">
        <div class="icon">${agent.avatar || "🤖"}</div>
        <h3>Chatting with ${agent.name}</h3>
        <p>Goal: "${agent.goal}"</p>
        <p class="text-secondary" style="font-size: 11px; margin-top: 8px;">Try typing: <br><i>"Show me the impact of ₹8000 and write Rohan an email"</i> or <br><i>"Find a volunteer who knows logistics."</i></p>
      </div>
    `;
  } else {
    thread.forEach(msg => {
      const bubble = document.createElement("div");
      bubble.className = `message-bubble ${msg.sender}`;
      
      const parsedText = parseMarkdown(msg.text);
      bubble.innerHTML = `
        <div class="message-text">${parsedText}</div>
        <div class="message-sender">${msg.sender === "user" ? "You" : agent.name}</div>
      `;
      chatFeed.appendChild(bubble);
    });
  }
  
  // Input
  const chatInput = document.createElement("div");
  chatInput.className = "chat-input-bar";
  chatInput.innerHTML = `
    <div class="chat-input-container">
      <textarea id="chat-textarea" placeholder="Ask ${agent.name} to run queries, draft emails, or record details..." rows="1"></textarea>
    </div>
    <button id="chat-send-btn" class="btn-primary" ${state.isProcessing ? "disabled" : ""}>Send 🚀</button>
  `;
  
  // Assemble
  workspace.innerHTML = chatHeader;
  workspace.appendChild(chatFeed);
  workspace.appendChild(chatInput);
  
  // Scroll to bottom
  chatFeed.scrollTop = chatFeed.scrollHeight;
  
  // Hook events
  document.getElementById("clear-chat-btn").addEventListener("click", () => {
    state.chatThreads[agent.id] = [];
    renderChatWorkspace();
  });
  
  const textarea = document.getElementById("chat-textarea");
  const sendBtn = document.getElementById("chat-send-btn");
  
  textarea.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      triggerAgentQuery();
    }
  });
  
  sendBtn.addEventListener("click", () => {
    triggerAgentQuery();
  });
}

async function triggerAgentQuery() {
  const textarea = document.getElementById("chat-textarea");
  const query = textarea.value.trim();
  if (!query || state.isProcessing) return;
  
  state.isProcessing = true;
  document.getElementById("chat-send-btn").disabled = true;
  textarea.disabled = true;
  
  // Push user message
  const thread = state.chatThreads[state.selectedAgentId];
  thread.push({ sender: "user", text: query });
  
  renderChatWorkspace();
  
  // Add typing indicator
  const feedBox = document.getElementById("chat-feed-box");
  const typing = document.createElement("div");
  typing.className = "typing-indicator";
  typing.id = "typing-indicator-node";
  typing.innerHTML = `<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>`;
  feedBox.appendChild(typing);
  feedBox.scrollTop = feedBox.scrollHeight;

  // Open console terminal automatically
  openConsolePane();

  try {
    const agents = agentEngine.getAgents();
    const agent = agents.find(a => a.id === state.selectedAgentId);
    
    // Call agent logic
    const responseText = await agentEngine.runAgent(agent.id, query, thread.slice(0, -1), state.apiKey);
    
    // Remove typing
    const indicator = document.getElementById("typing-indicator-node");
    if (indicator) indicator.remove();
    
    // Push agent message
    thread.push({ sender: "agent", text: responseText });
  } catch (err) {
    const indicator = document.getElementById("typing-indicator-node");
    if (indicator) indicator.remove();
    
    thread.push({ sender: "agent", text: `⚠️ **Error executing agent loop**: ${err.message}` });
  } finally {
    state.isProcessing = false;
    renderChatWorkspace();
  }
}

// 2. MULTI-AGENT WORKFLOWS VIEW
function renderWorkflowsView() {
  const container = document.getElementById("active-view-container");
  
  const mainDiv = document.createElement("div");
  mainDiv.className = "workflow-workspace";
  
  // Pre-configured workflow cards
  const gridLabel = document.createElement("h3");
  gridLabel.className = "text-secondary";
  gridLabel.style.fontSize = "14px";
  gridLabel.textContent = "Select a Multi-Agent Automation Workflow:";
  mainDiv.appendChild(gridLabel);

  const cardsGrid = document.createElement("div");
  cardsGrid.className = "workflow-selector-grid";
  
  PRECONFIGURED_WORKFLOWS.forEach(wf => {
    const card = document.createElement("div");
    card.className = "workflow-card";
    
    let stepsSummary = "";
    wf.steps.forEach(st => {
      stepsSummary += `
        <div class="step-indicator">
          <span class="num">${st.stepIndex}</span>
          <span class="role">${getAgentNameById(st.agentId)}:</span>
          <span class="task" title="${st.task}">${st.task}</span>
        </div>
      `;
    });

    card.innerHTML = `
      <div>
        <h3>${wf.title}</h3>
        <p>${wf.description}</p>
        <div class="workflow-steps-summary">
          ${stepsSummary}
        </div>
      </div>
      <button class="btn-primary" id="btn-wf-select-${wf.id}">Load Workflow ⛓️</button>
    `;
    
    cardsGrid.appendChild(card);
  });
  
  mainDiv.appendChild(cardsGrid);
  
  // Workflow Execution Board
  const board = document.createElement("div");
  board.className = "workflow-execution-board";
  board.id = "workflow-exec-board";
  mainDiv.appendChild(board);
  
  container.appendChild(mainDiv);
  
  // Attach card load buttons
  PRECONFIGURED_WORKFLOWS.forEach(wf => {
    document.getElementById(`btn-wf-select-${wf.id}`).addEventListener("click", () => {
      state.selectedWorkflowId = wf.id;
      drawWorkflowExecutionBoard();
      // Scroll down to board
      document.getElementById("workflow-exec-board").scrollIntoView({ behavior: "smooth" });
    });
  });

  drawWorkflowExecutionBoard();
}

function drawWorkflowExecutionBoard() {
  const board = document.getElementById("workflow-exec-board");
  if (!board) return;
  
  const wf = PRECONFIGURED_WORKFLOWS.find(w => w.id === state.selectedWorkflowId);
  if (!wf) {
    board.innerHTML = `<div class="chat-placeholder"><h3>Select a workflow to configure.</h3></div>`;
    return;
  }
  
  // Header
  const header = `
    <div class="execution-board-header">
      <div>
        <h3>Workflow execution: ${wf.title}</h3>
        <p class="text-secondary" style="font-size: 12px; margin-top: 4px;">Automates sequential tasks across NayePankh coordinator agents.</p>
      </div>
      <button class="btn-primary" id="run-wf-btn" ${state.isProcessing ? "disabled" : ""}>Run Pipeline 🚀</button>
    </div>
  `;
  
  // Nodes representation
  let nodesHtml = "";
  wf.steps.forEach(st => {
    nodesHtml += `
      <div class="node-card" id="wf-node-${st.stepIndex}">
        <div class="node-pulse-indicator"></div>
        <div class="node-header">
          <span class="badge">Step ${st.stepIndex}</span>
          <span style="font-size:16px;">${getAgentAvatarById(st.agentId)}</span>
        </div>
        <h4>${getAgentNameById(st.agentId)}</h4>
        <p>${st.task}</p>
      </div>
    `;
  });
  
  const nodesRow = `
    <div class="workflow-steps-nodes">
      ${nodesHtml}
    </div>
  `;

  // Output cards container
  const outputBox = `
    <div class="workflow-out-cards" id="wf-outputs-box">
      <div class="console-placeholder" style="padding: 24px; background: rgba(0,0,0,0.1); border-radius:12px;">Outputs will be generated step-by-step during execution.</div>
    </div>
  `;

  board.innerHTML = header + nodesRow + outputBox;

  // Run execution
  document.getElementById("run-wf-btn").addEventListener("click", async () => {
    await runWorkflowSequence(wf);
  });
}

async function runWorkflowSequence(wf) {
  if (state.isProcessing) return;
  state.isProcessing = true;
  document.getElementById("run-wf-btn").disabled = true;

  const outputsBox = document.getElementById("wf-outputs-box");
  outputsBox.innerHTML = ""; // Clear placeholder
  
  // Clear highlighted nodes
  wf.steps.forEach(st => {
    const node = document.getElementById(`wf-node-${st.stepIndex}`);
    if (node) node.className = "node-card";
  });

  // Open console terminal automatically
  openConsolePane();

  // Set step change callback
  workflowExecutor.setStepChangeCallback((event) => {
    const node = document.getElementById(`wf-node-${event.stepIndex}`);
    
    if (event.status === "started") {
      if (node) node.className = "node-card active";
      
      const outCard = document.createElement("div");
      outCard.className = `step-output-box c${event.stepIndex}`;
      outCard.id = `wf-out-card-${event.stepIndex}`;
      outCard.innerHTML = `
        <h4>Step ${event.stepIndex}: ${getAgentNameById(event.agentId)} executing...</h4>
        <div class="typing-indicator" style="margin-top: 8px;">
          <div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>
        </div>
      `;
      outputsBox.appendChild(outCard);
      outCard.scrollIntoView({ behavior: "smooth" });
    } else if (event.status === "completed") {
      if (node) node.className = "node-card completed";
      
      const outCard = document.getElementById(`wf-out-card-${event.stepIndex}`);
      if (outCard) {
        const parsedText = parseMarkdown(event.output);
        outCard.innerHTML = `
          <h4>✅ Step ${event.stepIndex}: ${getAgentNameById(event.agentId)} (Completed)</h4>
          <div class="markdown-body">${parsedText}</div>
        `;
      }
    }
  });

  try {
    await workflowExecutor.executeWorkflow(wf.id, state.apiKey);
  } catch (err) {
    outputsBox.innerHTML += `
      <div style="color:var(--danger); padding:16px; border: 1px solid var(--danger); border-radius:12px; margin-top:16px; font-size:13px;">
        ⚠️ **Pipeline Interrupted**: ${err.message}
      </div>
    `;
  } finally {
    state.isProcessing = false;
    const runBtn = document.getElementById("run-wf-btn");
    if (runBtn) runBtn.disabled = false;
  }
}

// 3. AGENT REGISTRY VIEW
function renderRegistryView() {
  const container = document.getElementById("active-view-container");
  
  const mainDiv = document.createElement("div");
  mainDiv.className = "registry-workspace";
  
  // Registry Grid
  const grid = document.createElement("div");
  grid.className = "registry-grid";
  
  const agents = agentEngine.getAgents();
  
  agents.forEach(agent => {
    const card = document.createElement("div");
    card.className = "agent-registry-card";
    
    // Check if custom to show delete button
    const isCustom = !DEFAULT_AGENTS.some(a => a.id === agent.id);
    const deleteBtn = isCustom ? `<div class="delete-badge" id="delete-agent-${agent.id}" title="Delete Custom Agent">✕</div>` : "";
    
    let toolsHtml = "";
    agent.tools.forEach(t => {
      toolsHtml += `<span class="tool-chip">${t}</span>`;
    });

    card.innerHTML = `
      ${deleteBtn}
      <div class="registry-card-header">
        <div class="avatar">${agent.avatar || "🤖"}</div>
        <div>
          <h3>${agent.name}</h3>
          <span>${agent.role}</span>
        </div>
      </div>
      <p class="backstory" title="${agent.backstory}">"${agent.backstory}"</p>
      <div style="font-size:11px; font-weight:600; color:var(--text-muted); margin-top:6px;">AVAILABLE CAPABILITIES:</div>
      <div class="tools-chips">
        ${toolsHtml}
      </div>
      <div class="footer">
        <span>Temp: ${agent.temperature}</span>
        <span>Goal-oriented</span>
      </div>
    `;
    grid.appendChild(card);
  });
  
  mainDiv.appendChild(grid);
  
  // Custom Agent Configurator Form
  const formPanel = document.createElement("div");
  formPanel.className = "agent-creation-panel";
  formPanel.innerHTML = `
    <h3>Create Custom Agent</h3>
    <form id="create-agent-form">
      <div class="creation-form-grid">
        <div class="form-group">
          <label for="agent-name">Agent Name</label>
          <input type="text" id="agent-name" placeholder="e.g. Outreach Coordinator" required>
        </div>
        <div class="form-group">
          <label for="agent-avatar">Avatar Emoji</label>
          <select id="agent-avatar">
            <option value="🤖">🤖 Robot</option>
            <option value="🙋‍♂️">🙋‍♂️ Assistant</option>
            <option value="💼">💼 Planner</option>
            <option value="🌍">🌍 Ambassador</option>
            <option value="🩺">🩺 Medical Coordinator</option>
            <option value="🎓">🎓 Education Specialist</option>
            <option value="📝">📝 Copywriter</option>
          </select>
        </div>
        <div class="form-group">
          <label for="agent-role">Role Description</label>
          <input type="text" id="agent-role" placeholder="e.g. Content Writer and SEO Coordinator" required>
        </div>
        <div class="form-group">
          <label for="agent-temp">Temperature (Creativity)</label>
          <select id="agent-temp">
            <option value="0.1">0.1 - Focused & Deterministic</option>
            <option value="0.3" selected>0.3 - Structured & Balanced</option>
            <option value="0.5">0.5 - Moderately Creative</option>
            <option value="0.7">0.7 - Creative Copywriter</option>
          </select>
        </div>
        <div class="form-group full-width">
          <label for="agent-goal">Core Goal</label>
          <input type="text" id="agent-goal" placeholder="What is the agent's main mission?" required>
        </div>
        <div class="form-group full-width">
          <label for="agent-backstory">Agent Backstory (System Context)</label>
          <textarea id="agent-backstory" placeholder="Detail the agent's background, personality, and execution guidelines..." required></textarea>
        </div>
        <div class="form-group full-width">
          <label>Select Tools / Actions Exposed to Agent</label>
          <div class="checkbox-grid">
            <div class="checkbox-item">
              <input type="checkbox" id="tool-fetch-stats" value="fetch_ngo_stats" checked>
              <label for="tool-fetch-stats" title="fetch_ngo_stats">Fetch NGO Stats</label>
            </div>
            <div class="checkbox-item">
              <input type="checkbox" id="tool-calc-impact" value="calculate_impact" checked>
              <label for="tool-calc-impact" title="calculate_impact">Calculate Impact</label>
            </div>
            <div class="checkbox-item">
              <input type="checkbox" id="tool-search-vol" value="search_volunteers" checked>
              <label for="tool-search-vol" title="search_volunteers">Search Volunteers</label>
            </div>
            <div class="checkbox-item">
              <input type="checkbox" id="tool-draft-email" value="draft_email" checked>
              <label for="tool-draft-email" title="draft_email">Draft Email</label>
            </div>
            <div class="checkbox-item">
              <input type="checkbox" id="tool-gen-post" value="generate_social_post">
              <label for="tool-gen-post" title="generate_social_post">Generate Social Post</label>
            </div>
            <div class="checkbox-item">
              <input type="checkbox" id="tool-mem-ops" value="write_agent_memory" checked>
              <label for="tool-mem-ops" title="write_agent_memory">Read/Write Memories</label>
            </div>
          </div>
        </div>
      </div>
      <button type="submit" class="btn-primary">Register Custom Agent 📦</button>
    </form>
  `;
  
  mainDiv.appendChild(formPanel);
  container.appendChild(mainDiv);

  // Bind submit event
  document.getElementById("create-agent-form").addEventListener("submit", (e) => {
    e.preventDefault();
    
    const name = document.getElementById("agent-name").value.trim();
    const avatar = document.getElementById("agent-avatar").value;
    const role = document.getElementById("agent-role").value.trim();
    const temp = parseFloat(document.getElementById("agent-temp").value);
    const goal = document.getElementById("agent-goal").value.trim();
    const backstory = document.getElementById("agent-backstory").value.trim();
    
    // Gather tools
    const selectedTools = [];
    if (document.getElementById("tool-fetch-stats").checked) selectedTools.push("fetch_ngo_stats");
    if (document.getElementById("tool-calc-impact").checked) selectedTools.push("calculate_impact");
    if (document.getElementById("tool-search-vol").checked) selectedTools.push("search_volunteers");
    if (document.getElementById("tool-draft-email").checked) selectedTools.push("draft_email");
    if (document.getElementById("tool-gen-post").checked) selectedTools.push("generate_social_post");
    if (document.getElementById("tool-mem-ops").checked) {
      selectedTools.push("write_agent_memory");
      selectedTools.push("query_agent_memory");
    }

    const newAgent = {
      id: "custom-" + Date.now(),
      name,
      avatar,
      role,
      temperature: temp,
      goal,
      backstory,
      tools: selectedTools
    };

    agentEngine.saveCustomAgent(newAgent);
    alert(`Custom Agent '${name}' registered in system!`);
  });

  // Bind delete events
  agents.forEach(agent => {
    const del = document.getElementById(`delete-agent-${agent.id}`);
    if (del) {
      del.addEventListener("click", () => {
        if (confirm(`Are you sure you want to delete the custom agent '${agent.name}'?`)) {
          agentEngine.deleteCustomAgent(agent.id);
        }
      });
    }
  });
}

// 4. DATABASE & LOGS VIEW
function renderDatabaseView() {
  const container = document.getElementById("active-view-container");
  
  const mainDiv = document.createElement("div");
  mainDiv.className = "db-workspace";
  
  // Database sub-tabs
  const tabsDiv = document.createElement("div");
  tabsDiv.className = "db-tabs";
  
  const tables = [
    { key: "volunteers", label: "🙋‍♂️ Volunteers" },
    { key: "donations", label: "💰 Donations" },
    { key: "campaigns", label: "📢 Campaigns" },
    { key: "outreach", label: "📧 Outreach Logs" },
    { key: "memories", label: "🧠 Agent Memories" }
  ];
  
  tables.forEach(t => {
    const btn = document.createElement("button");
    btn.className = `db-tab-btn ${t.key === state.dbActiveTab ? "active" : ""}`;
    btn.textContent = t.label;
    btn.addEventListener("click", () => {
      state.dbActiveTab = t.key;
      document.querySelectorAll(".db-tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderActiveTable();
    });
    tabsDiv.appendChild(btn);
  });
  
  mainDiv.appendChild(tabsDiv);
  
  // Table Container Card
  const tableCard = document.createElement("div");
  tableCard.className = "db-table-card";
  tableCard.id = "db-table-viewport";
  mainDiv.appendChild(tableCard);
  
  container.appendChild(mainDiv);
  
  // Initial draw
  renderActiveTable();
}

function renderActiveTable() {
  const viewport = document.getElementById("db-table-viewport");
  if (!viewport) return;
  
  const tableData = db.getTable(state.dbActiveTab);
  
  if (tableData.length === 0) {
    viewport.innerHTML = `<div class="console-placeholder" style="padding:48px;">No records on file in this table.</div>`;
    return;
  }
  
  let headerHtml = "";
  let rowsHtml = "";
  
  if (state.dbActiveTab === "volunteers") {
    headerHtml = `<tr><th>ID</th><th>Name</th><th>Email</th><th>Skills</th><th>Availability</th><th>Assigned Task</th></tr>`;
    tableData.forEach(v => {
      const skillsHtml = v.skills.map(s => `<span class="tool-chip">${s}</span>`).join(" ");
      rowsHtml += `
        <tr>
          <td><code>${v.id}</code></td>
          <td><strong>${v.name}</strong></td>
          <td>${v.email}</td>
          <td>${skillsHtml}</td>
          <td>${v.availability}</td>
          <td><span class="badge-ui ${v.assignedTask !== "None" ? "success" : "info"}">${v.assignedTask}</span></td>
        </tr>
      `;
    });
  } else if (state.dbActiveTab === "donations") {
    headerHtml = `<tr><th>ID</th><th>Donor Name</th><th>Email</th><th>Amount</th><th>Date</th><th>Outreach Status</th></tr>`;
    tableData.forEach(d => {
      rowsHtml += `
        <tr>
          <td><code>${d.id}</code></td>
          <td><strong>${d.donorName}</strong></td>
          <td>${d.email}</td>
          <td style="color:var(--success); font-weight:600;">₹${d.amount.toLocaleString()}</td>
          <td>${d.date}</td>
          <td>
            <span class="badge-ui ${d.thanked ? "success" : "warning"}">
              ${d.thanked ? "Thanked ✅" : "Pending Thank-You ⏳"}
            </span>
          </td>
        </tr>
      `;
    });
  } else if (state.dbActiveTab === "campaigns") {
    headerHtml = `<tr><th>ID</th><th>Campaign Title</th><th>Target</th><th>Raised</th><th>Status</th><th>Volunteers</th><th>Description</th></tr>`;
    tableData.forEach(c => {
      rowsHtml += `
        <tr>
          <td><code>${c.id}</code></td>
          <td><strong>${c.title}</strong></td>
          <td>₹${c.target.toLocaleString()}</td>
          <td style="color:var(--success); font-weight:600;">₹${c.raised.toLocaleString()}</td>
          <td><span class="badge-ui ${c.status === "Completed" ? "success" : "info"}">${c.status}</span></td>
          <td>${c.activeVolunteers}</td>
          <td style="color:var(--text-secondary); max-width: 250px;" title="${c.description}">${c.description}</td>
        </tr>
      `;
    });
  } else if (state.dbActiveTab === "outreach") {
    headerHtml = `<tr><th>ID</th><th>Channel</th><th>Recipient</th><th>Subject / Subject Context</th><th>Content Body</th><th>Timestamp</th></tr>`;
    tableData.forEach(l => {
      rowsHtml += `
        <tr>
          <td><code>${l.id}</code></td>
          <td><span class="badge-ui success">${l.type}</span></td>
          <td><code>${l.recipient}</code></td>
          <td><strong>${l.subject}</strong></td>
          <td><div class="pre-body">${l.body}</div></td>
          <td>${new Date(l.timestamp).toLocaleTimeString()}</td>
        </tr>
      `;
    });
  } else if (state.dbActiveTab === "memories") {
    headerHtml = `<tr><th>ID</th><th>Owner Agent</th><th>Reference Key</th><th>Memory Context</th><th>Last Modified</th></tr>`;
    tableData.forEach(m => {
      rowsHtml += `
        <tr>
          <td><code>${m.id}</code></td>
          <td><span class="badge-ui info">${m.agentName}</span></td>
          <td><strong>${m.key}</strong></td>
          <td style="color: #fbd38d;">${m.value}</td>
          <td>${new Date(m.timestamp).toLocaleDateString()} ${new Date(m.timestamp).toLocaleTimeString()}</td>
        </tr>
      `;
    });
  }
  
  viewport.innerHTML = `
    <div class="table-responsive">
      <table class="custom-table">
        <thead>${headerHtml}</thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

// 5. SETTINGS VIEW
function renderSettingsView() {
  const container = document.getElementById("active-view-container");
  
  const mainDiv = document.createElement("div");
  mainDiv.className = "settings-workspace";
  
  mainDiv.innerHTML = `
    <h3>Settings & API Configuration</h3>
    <div class="settings-description">
      By default, PankhAgent Hub operates in a sophisticated local <strong>Simulation Mode</strong>. If you provide a Google Gemini API Key, the application will make live client-side requests to <code>gemini-1.5-flash</code>. This enables genuine conversational dialogue and real function-calling tool execution.
    </div>

    <div class="form-group" style="margin-top: 10px;">
      <label for="settings-api-key">Gemini API Key</label>
      <div class="api-key-input-container">
        <input type="password" id="settings-api-key" placeholder="Paste your AIzaSy... API key here" value="${state.apiKey}">
        <button id="save-api-btn" class="btn-primary">Save Key 🔑</button>
      </div>
      <p class="text-secondary" style="font-size: 11px; margin-top: 6px;">Your API Key is saved locally in your browser's <code>localStorage</code>. It is never uploaded to any external server besides direct API requests to Google's official Gemini endpoint.</p>
    </div>

    <div style="border-top:1px solid var(--border-color); padding-top:20px; margin-top:10px;">
      <h4 style="font-family:var(--font-heading); font-size:15px; color:var(--danger); margin-bottom:8px;">Danger Zone</h4>
      <div class="settings-description" style="margin-bottom:12px;">Resetting databases restores the volunteer lists, donation counters, outreach emails, and memory blocks back to their original initial sample dataset.</div>
      <button id="settings-reset-db-btn" class="btn-secondary" style="border-color:var(--danger); color:var(--danger);">Reset Databases to Defaults</button>
    </div>
  `;
  
  container.appendChild(mainDiv);

  // Bind settings events
  document.getElementById("save-api-btn").addEventListener("click", () => {
    const key = document.getElementById("settings-api-key").value.trim();
    state.apiKey = key;
    localStorage.setItem("np_gemini_api_key", key);
    updateEngineStatus();
    alert("Gemini API Key saved successfully.");
  });

  document.getElementById("settings-reset-db-btn").addEventListener("click", () => {
    if (confirm("Reset databases and delete custom agents/memories?")) {
      db.resetDatabase();
      localStorage.removeItem("np_custom_agents");
      alert("System restored to defaults.");
      updateHeaderStats();
    }
  });
}

// --- CONSOLE LOGGER UTILITIES ---

function appendConsoleLog(entry) {
  const container = document.getElementById("console-logs-container");
  if (!container) return;
  
  // Remove placeholder if present
  const placeholder = container.querySelector(".console-placeholder");
  if (placeholder) placeholder.remove();
  
  const entryDiv = document.createElement("div");
  entryDiv.className = `log-entry ${entry.type}`;
  
  let typeLabel = entry.type;
  if (typeLabel === "tool_call") typeLabel = "tool call";
  if (typeLabel === "tool_observation") typeLabel = "observation";

  let dataHtml = "";
  if (entry.data) {
    dataHtml = `<div class="data-dump">${JSON.stringify(entry.data, null, 2)}</div>`;
  }

  entryDiv.innerHTML = `
    <span class="time">[${entry.timestamp}]</span>
    <span class="agent">${entry.agentName}</span>
    <span class="type-badge">${typeLabel}</span>
    <div class="content">
      ${entry.content}
      ${dataHtml}
    </div>
  `;
  
  container.appendChild(entryDiv);
  
  // Scroll to bottom
  container.scrollTop = container.scrollHeight;
  
  // Increment counter
  state.logCount++;
  updateLogCountBadge();
}

function updateLogCountBadge() {
  const badge = document.getElementById("log-count");
  if (badge) {
    badge.textContent = `${state.logCount} logs`;
  }
}

function openConsolePane() {
  const pane = document.getElementById("console-pane");
  const toggleBtn = document.getElementById("toggle-console-btn");
  const mainPane = document.querySelector(".view-content");
  
  if (pane && pane.classList.contains("collapsed")) {
    pane.classList.remove("collapsed");
    pane.classList.add("expanded");
    if (toggleBtn) toggleBtn.textContent = "▼ Collapse";
    if (mainPane) mainPane.classList.add("console-open");
  }
}

// --- HELPER PARSERS ---

// A very simple Markdown parser to render titles, bold, bullets and inline code bubbles in chat logs
function parseMarkdown(text) {
  if (!text) return "";
  let html = text;
  
  // HTML Escape first
  html = html
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Headers (### Header)
  html = html.replace(/^### (.*$)/gim, '<h4>$1</h4>');
  html = html.replace(/^#### (.*$)/gim, '<h5>$1</h5>');
  
  // Bold (**text**)
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Bullet Lists (lines starting with - or *)
  html = html.replace(/^\s*[-*]\s+(.*)$/gim, '<li>$1</li>');
  
  // Wrap consecutive list items in <ul>
  // A crude regex replacement for this simple app
  html = html.replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>');
  
  // Fenced Code Blocks (```code```)
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');
  
  // Inline Code (`code`)
  html = html.replace(/`(.*?)`/g, '<code>$1</code>');

  // Paragraph lines
  html = html.split("\n\n").map(p => {
    if (p.startsWith("<h") || p.startsWith("<ul") || p.startsWith("<pre")) {
      return p;
    }
    return `<p>${p.replace(/\n/g, "<br>")}</p>`;
  }).join("");

  return html;
}

// General Utilities to resolve agent strings
function getAgentNameById(id) {
  const agents = agentEngine.getAgents();
  const agent = agents.find(a => a.id === id);
  return agent ? agent.name : "System Agent";
}

function getAgentAvatarById(id) {
  const agents = agentEngine.getAgents();
  const agent = agents.find(a => a.id === id);
  return agent ? agent.avatar : "🤖";
}
