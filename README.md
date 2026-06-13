# 🪶 PankhAgent Hub

**PankhAgent Hub** is a premium, responsive, and visually stunning Multi-Agent Simulator & Playground web application designed for the **NayePankh Foundation**. 

This system represents a state-of-the-art implementation of agentic software architecture, designed to automate NGO workflows like volunteer onboarding, donation tracking, impact reporting, and social media outreach.

---

## 🚀 Key Features

1. **🚀 Agent Playground**: Chat directly with specialist coordinators. The interface tracks individual conversation histories and displays real-time execution outputs.
2. **⛓️ Multi-Agent Workflows**: Run sequential automation pipelines where information is handed down from one agent to the next (e.g. Campaign Planner $\rightarrow$ Donation Concierge $\rightarrow$ Volunteer Matcher).
3. **📦 Agent Registry**: Create custom AI agents with distinct goals, backstories, temperatures, and custom tool access.
4. **📂 Local Database & Logs**: Watch a live database view of Volunteers, Donations, campaigns, outreach logs, and long-term memory records. Updates persist across browser refreshes via `localStorage`.
5. **⚙️ Dual Execution Engine**:
   - **Offline Simulation Mode**: Runs dynamic agent reasoning loops entirely client-side, executing real tools against the mock state.
   - **Live Gemini API Mode**: Input your Google Gemini API Key to run real LLM queries using standard ReAct (Reasoning and Acting) function-calling loops.
6. **💻 Real-Time Agent Execution Console**: A collapsible developer terminal drawer showing a color-coded log of agent **Thoughts**, **Tool Calls**, **Observations**, and final **Responses**.

---

## 🛠️ Architecture and Reasoning Loop

PankhAgent Hub implements the standard **ReAct (Reasoning + Acting) Agent framework**:

```
 ┌──────────────────────────────────────────┐
 │               User Prompt                │
 └────────────────────┬─────────────────────┘
                      ▼
 ┌──────────────────────────────────────────┐
 │        Prompt + System Instruction       │
 └────────────────────┬─────────────────────┘
                      ▼
        ┌─────────────┴─────────────┐
        ▼                           │
 ┌──────────────┐                   │ (No further tools)
 │ Agent Thought│                   │
 └──────┬───────┘                   │
        ▼                           │
 ┌──────────────┐                   │
 │  Tool Call   │                   │
 └──────┬───────┘                   │
        ▼                           │
 ┌──────────────┐                   │
 │ Observation  │                   │
 └──────┬───────┘                   │
        └─────────────┬─────────────┘
                      ▼
 ┌──────────────────────────────────────────┐
 │          Final Markdown Response         │
 └──────────────────────────────────────────┘
```

### 🧰 Available Agent Tools
- `fetch_ngo_stats`: Queries the database for total active campaigns, funds raised, and active volunteer counts.
- `calculate_impact`: Evaluates the real-world utility of a donation amount in INR (e.g., number of hot meals, educational kits, or hygiene supplies provided).
- `search_volunteers`: Filters the volunteer registry matching specific skills (e.g., "Teaching", "Medical", "Logistics").
- `draft_email`: Formulates onboarding/gratitude messages and automatically logs them to the Outreach Database table.
- `generate_social_post`: Auto-generates platform-specific marketing materials with hooks and relevant hashtags.
- `write_agent_memory` & `query_agent_memory`: Manages agent long-term memory logs.

---

## 💾 Folder Structure

```
pankh-agent/
├── index.html            # Core layout container (Sidebar, Viewport, Console Drawer)
├── package.json          # Node dependencies and scripts
├── src/
│   ├── app.js            # View router, DOM bindings, and markdown parser
│   ├── style.css         # Premium CSS styles (HSL palette, Glassmorphism, animations)
│   ├── mockDb.js         # Local database controller & CRUD operations
│   ├── tools.js          # Agent function definitions and schemas
│   ├── agentEngine.js    # ReAct agent loop (Live Gemini REST + Local Simulator)
│   └── workflowDesigner.js # Sequential multi-agent pipeline controller
```

---

## 💻 How to Install and Run Locally

### Prerequisites
Make sure you have **Node.js** (v18+) and **npm** installed.

### Setup Steps
1. Clone or download this project folder on your computer.
2. Open a terminal/command prompt and change directory into the folder:
   ```bash
   cd pankh-agent
   ```
3. Install the dependencies:
   ```bash
   npm install
   ```
4. Run the local development server:
   ```bash
   npm run dev
   ```
5. Click the local server link displayed (usually `http://localhost:5173`) to open the app in your browser.

---

## 🧪 Verification and Production Building

To verify that the code compiles successfully without any syntax errors or broken imports, run:
```bash
npm run build
```
This generates the optimized bundle under the `dist/` directory in under 100ms.

---

## 🤖 AI Internship Task Details

- **Internship**: AI Agent Development Internship
- **Task Option**: Option 2 (Practical Project Option)
- **NGO Context**: NayePankh Foundation
- **Features Highlighted**:
  - Memory: Supported via short-term conversational threads and long-term KV storage.
  - API Connection: Directly targets Google Gemini's REST API for live function-calling.
  - Multi-Agent System: Connects multiple agents in sequence, passing outputs down the chain.
  - Task Automation: Simulates automated background campaigns and volunteer assignments.
