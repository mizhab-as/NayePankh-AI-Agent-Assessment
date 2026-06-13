// agentEngine.js
// Handles agent definitions, agent execution loops (ReAct pattern), memory access, and API/Simulation routing.
import { executeTool, getToolSchemaList } from "./tools.js";

export const DEFAULT_AGENTS = [
  {
    id: "volunteer-matcher",
    name: "Volunteer Matcher",
    role: "Volunteer Onboarding & Task Matching Expert",
    goal: "Analyze volunteer profiles, search the registry, find campaigns matching their skills, and draft welcome onboarding invitations.",
    backstory: "You are the Volunteer Matcher Agent at NayePankh Foundation. You specialize in managing volunteers, identifying talent for active campaigns, and crafting onboarding correspondence. You are empathetic, detail-oriented, and highly organized.",
    temperature: 0.3,
    tools: ["search_volunteers", "draft_email", "write_agent_memory", "query_agent_memory"],
    avatar: "🤖"
  },
  {
    id: "donation-concierge",
    name: "Donation Concierge",
    role: "Donor Relations & Impact Analyst",
    goal: "Analyze incoming donations, compute real-world impact, write customized gratitude letters, and log donor preferences in memory.",
    backstory: "You are the Donation Concierge Agent at NayePankh Foundation. You manage donor relations and show deep appreciation. You calculate down to the rupee what a donor's contribution accomplishes, and draft heartfelt letters to retain donor trust.",
    temperature: 0.2,
    tools: ["calculate_impact", "draft_email", "fetch_ngo_stats", "write_agent_memory", "query_agent_memory"],
    avatar: "💖"
  },
  {
    id: "campaign-planner",
    name: "Campaign Planner",
    role: "NGO Campaign Planner & Content Coordinator",
    goal: "Review current NGO campaigns, fetch active statistics, plan campaign timelines, and draft formatted social media marketing posts.",
    backstory: "You are the Campaign Planner Agent at NayePankh Foundation. You are a strategic thinker who plans health camps, education drives, and food distributions. You write engaging social media announcements with strong hooks and relevant hashtags.",
    temperature: 0.5,
    tools: ["fetch_ngo_stats", "generate_social_post", "write_agent_memory", "query_agent_memory"],
    avatar: "📢"
  }
];

export class AgentEngine {
  constructor() {
    this.logsCallback = null;
  }

  setLogsCallback(callback) {
    this.logsCallback = callback;
  }

  log(agentName, type, content, data = null) {
    if (this.logsCallback) {
      this.logsCallback({
        timestamp: new Date().toLocaleTimeString(),
        agentName,
        type, // 'thought', 'tool_call', 'tool_observation', 'response', 'info', 'error'
        content,
        data
      });
    }
  }

  getAgents() {
    const customAgents = localStorage.getItem("np_custom_agents");
    const parsedCustom = customAgents ? JSON.parse(customAgents) : [];
    return [...DEFAULT_AGENTS, ...parsedCustom];
  }

  saveCustomAgent(agent) {
    const customAgents = localStorage.getItem("np_custom_agents");
    const list = customAgents ? JSON.parse(customAgents) : [];
    
    const idx = list.findIndex(a => a.id === agent.id);
    if (idx !== -1) {
      list[idx] = agent;
    } else {
      list.push(agent);
    }
    localStorage.setItem("np_custom_agents", JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("agents-updated"));
  }

  deleteCustomAgent(agentId) {
    const customAgents = localStorage.getItem("np_custom_agents");
    if (!customAgents) return;
    let list = JSON.parse(customAgents);
    list = list.filter(a => a.id !== agentId);
    localStorage.setItem("np_custom_agents", JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("agents-updated"));
  }

  // Core execution routing
  async runAgent(agentId, prompt, chatHistory = [], apiKey = "") {
    const agents = this.getAgents();
    const agent = agents.find(a => a.id === agentId);
    if (!agent) {
      throw new Error(`Agent with ID ${agentId} not found.`);
    }

    this.log(agent.name, "info", `Initializing Agent session with goal: "${agent.goal}"`);

    if (apiKey && apiKey.trim() !== "") {
      try {
        return await this.runRealGeminiAgent(agent, prompt, chatHistory, apiKey);
      } catch (err) {
        this.log(agent.name, "error", `Gemini API execution failed: ${err.message}. Falling back to simulation.`);
        return await this.runSimulatedAgent(agent, prompt, chatHistory);
      }
    } else {
      return await this.runSimulatedAgent(agent, prompt, chatHistory);
    }
  }

  // 1. REAL GEMINI AGENT EXECUTION (via fetch to REST endpoint)
  async runRealGeminiAgent(agent, prompt, chatHistory, apiKey) {
    this.log(agent.name, "info", "Connecting to Gemini API...");
    
    // Prepare conversation messages
    // Format tools
    const availableTools = getToolSchemaList().filter(t => agent.tools.includes(t.name));
    const toolsConfig = availableTools.length > 0 ? [{ functionDeclarations: availableTools }] : [];

    // System instruction
    const systemInstruction = `You are ${agent.name}, acting as the ${agent.role}.
Goal: ${agent.goal}
Backstory: ${agent.backstory}
Available Tools: You have access to tools. If you need details from the database or need to perform an action (like email drafting or impact calculation), you MUST call the appropriate function. Do not make up stats; query them.
Memory: Record important user details using 'write_agent_memory' and recall them using 'query_agent_memory'. Keep facts updated.
Response Style: Keep answers professional, supportive, and formatted in markdown.`;

    // Initialize messages array
    const contents = [];
    
    // Append history
    chatHistory.forEach(h => {
      contents.push({
        role: h.sender === "user" ? "user" : "model",
        parts: [{ text: h.text }]
      });
    });

    // Append current prompt
    contents.push({
      role: "user",
      parts: [{ text: prompt }]
    });

    let loopCount = 0;
    const maxLoops = 6;
    let currentResponseText = "";

    while (loopCount < maxLoops) {
      loopCount++;
      
      const requestPayload = {
        contents: contents,
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        generationConfig: {
          temperature: agent.temperature,
          maxOutputTokens: 1000
        }
      };

      if (toolsConfig.length > 0) {
        requestPayload.tools = toolsConfig;
      }

      this.log(agent.name, "info", `Sending request to Gemini (Turn ${loopCount})...`);

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || `HTTP status ${response.status}`);
      }

      const responseData = await response.json();
      const candidate = responseData.candidates?.[0];
      const modelMessage = candidate?.content;
      
      if (!modelMessage) {
        throw new Error("Empty response from Gemini API.");
      }

      // Add model response to contents list
      contents.push(modelMessage);

      const parts = modelMessage.parts || [];
      const functionCalls = parts.filter(p => p.functionCall);
      const textParts = parts.filter(p => p.text);

      if (textParts.length > 0) {
        currentResponseText += textParts.map(p => p.text).join("\n");
      }

      // Check if the model wants to call tools
      if (functionCalls.length > 0) {
        const toolCall = functionCalls[0].functionCall;
        const toolName = toolCall.name;
        const toolArgs = toolCall.args;

        this.log(agent.name, "thought", `Decided to use tool '${toolName}' with arguments: ${JSON.stringify(toolArgs)}`);
        this.log(agent.name, "tool_call", `Executing tool '${toolName}'...`, toolArgs);

        let observation;
        try {
          // Add agentName into args if not provided for memory tools
          if ((toolName === "write_agent_memory" || toolName === "query_agent_memory") && !toolArgs.agentName) {
            toolArgs.agentName = agent.name;
          }
          observation = await executeTool(toolName, toolArgs);
          this.log(agent.name, "tool_observation", `Tool output from '${toolName}':`, observation);
        } catch (err) {
          observation = { success: false, error: err.message };
          this.log(agent.name, "error", `Tool execution failed: ${err.message}`);
        }

        // Send observation back to the model
        contents.push({
          role: "function",
          parts: [{
            functionResponse: {
              name: toolName,
              response: observation
            }
          }]
        });

      } else {
        // No function calls, the model has finished reasoning
        this.log(agent.name, "response", "Successfully formulated final response.");
        return currentResponseText;
      }
    }

    return currentResponseText || "Agent reached maximum execution steps.";
  }

  // 2. SIMULATED AGENT EXECUTION
  // Runs entirely client-side, executing real tools against mock state and writing realistic thoughts.
  async runSimulatedAgent(agent, prompt, chatHistory) {
    this.log(agent.name, "info", "Running in local Simulation Mode (no API key detected or fallback triggered).");

    const promptLower = prompt.toLowerCase();
    let steps = [];
    let finalAnswer = "";

    // Helper to sleep for organic pacing
    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // Dynamic reasoning logic based on user prompt and agent capabilities
    if (agent.id === "donation-concierge" || promptLower.includes("donat") || promptLower.includes("money") || promptLower.includes("contribut") || /\d+/.test(prompt)) {
      // 1. Donation Logic
      const amountMatch = prompt.match(/\b\d{3,7}\b/);
      const amount = amountMatch ? parseInt(amountMatch[0], 10) : 5000;

      // Step 1: Thought
      this.log(agent.name, "thought", `The user is inquiring about donation impact or donor records. Let me calculate the exact impact breakdown for ₹${amount} and retrieve current campaigns to align goals.`);
      await delay(1200);

      // Step 2: Tool Call 1 (fetch_ngo_stats)
      this.log(agent.name, "tool_call", "Calling tool 'fetch_ngo_stats'...", {});
      const stats = await executeTool("fetch_ngo_stats", {});
      this.log(agent.name, "tool_observation", "Tool output from 'fetch_ngo_stats':", stats);
      await delay(1000);

      // Step 3: Tool Call 2 (calculate_impact)
      this.log(agent.name, "thought", `Now calculating the specific community impact of ₹${amount} INR to provide concrete statistics.`);
      await delay(1000);
      this.log(agent.name, "tool_call", "Calling tool 'calculate_impact'...", { amount });
      const impact = await executeTool("calculate_impact", { amount });
      this.log(agent.name, "tool_observation", "Tool output from 'calculate_impact':", impact);
      await delay(1200);

      // Step 4: Tool Call 3 (draft_email)
      const donorEmail = promptLower.includes("@") ? (prompt.match(/[\w.-]+@[\w.-]+\.\w+/)?.[0] || "donor@example.com") : "rohan.mehta@example.com";
      const donorName = prompt.match(/donor\s+(\w+)/i)?.[1] || "Rohan Mehta";
      
      this.log(agent.name, "thought", `Drafting an appreciative thank-you letter for donor '${donorName}' outlining this exact impact. I will also save a memory of this interaction.`);
      await delay(1200);

      const emailSubject = `Heartfelt Thanks for your support - NayePankh Foundation`;
      const emailBody = `Dear ${donorName},\n\nWe are deeply grateful for your support of INR ${amount}. Because of your kindness, NayePankh Foundation can:\n- ${impact.impactSummary}\n\nYour contribution brings new wings (Naye Pankh) to our children. We will keep you updated on our drives.\n\nWarm regards,\nNayePankh Donor Relations`;
      
      this.log(agent.name, "tool_call", "Calling tool 'draft_email'...", { recipient: donorEmail, subject: emailSubject, body: emailBody });
      const emailResult = await executeTool("draft_email", { recipient: donorEmail, subject: emailSubject, body: emailBody });
      this.log(agent.name, "tool_observation", "Tool output from 'draft_email':", emailResult);
      await delay(1000);

      // Step 5: Memory Write
      this.log(agent.name, "tool_call", "Calling tool 'write_agent_memory'...", { agentName: agent.name, key: `${donorName} preference`, value: `Contributed INR ${amount}. Appreciates impact reports on education.` });
      const memResult = await executeTool("write_agent_memory", { agentName: agent.name, key: `${donorName} preference`, value: `Contributed INR ${amount}. Appreciates impact reports on education.` });
      this.log(agent.name, "tool_observation", "Tool output from 'write_agent_memory':", memResult);
      await delay(1000);

      // Step 6: Response
      this.log(agent.name, "thought", "I have calculated the impact, drafted the thank-you email, and updated my long-term memory. Formulating final response to the user.");
      await delay(1000);

      finalAnswer = `### 💖 Donation Impact & Outreach Report

Thank you for requesting information on NayePankh's donation systems. I have executed the necessary database queries, calculated the impact ratios, and drafted our donor gratitude email.

#### 📊 Current NGO Campaign Status:
- Total Campaigns Running: **${stats.stats.campaignsCount}**
- Total Contributions Tracked: **₹${stats.stats.totalDonationsReceivedINR.toLocaleString()}**
- Active Education Campaign raised: **₹65,000 / ₹100,000**

#### 🎒 Impact Breakdown for ₹${amount.toLocaleString()}:
*${impact.impactSummary}*

#### 📧 On-File Action & Onboarding:
- **Thank-You Email Drafted**: Logged in outreach system (Draft ID: \`${emailResult.draftId}\`).
- **Recipient**: \`${donorEmail}\`
- **Memory Saved**: Logged donor preferences in long-term memory.

---
*Generated by **Donation Concierge Agent** (Simulated)*`;

    } else if (agent.id === "volunteer-matcher" || promptLower.includes("volunteer") || promptLower.includes("skill") || promptLower.includes("teach") || promptLower.includes("medic") || promptLower.includes("design") || promptLower.includes("hire") || promptLower.includes("find")) {
      // 2. Volunteer Matching Logic
      let skillQuery = "Teaching";
      if (promptLower.includes("medic") || promptLower.includes("health") || promptLower.includes("hygiene")) {
        skillQuery = "Medical";
      } else if (promptLower.includes("social") || promptLower.includes("design") || promptLower.includes("media") || promptLower.includes("content")) {
        skillQuery = "Social Media";
      } else if (promptLower.includes("logistics") || promptLower.includes("event") || promptLower.includes("distribution")) {
        skillQuery = "Logistics";
      }

      this.log(agent.name, "thought", `The user wants to match or search volunteers for an initiative. Querying the volunteer database for skill: '${skillQuery}'.`);
      await delay(1200);

      // Step 2: Tool Call 1 (search_volunteers)
      this.log(agent.name, "tool_call", "Calling tool 'search_volunteers'...", { skill: skillQuery });
      const searchResult = await executeTool("search_volunteers", { skill: skillQuery });
      this.log(agent.name, "tool_observation", "Tool output from 'search_volunteers':", searchResult);
      await delay(1000);

      // Step 3: Memory Query
      this.log(agent.name, "thought", "Searching my long-term memory for any historical preference notes on volunteers.");
      await delay(1000);
      this.log(agent.name, "tool_call", "Calling tool 'query_agent_memory'...", { agentName: agent.name, keyQuery: skillQuery });
      const memQuery = await executeTool("query_agent_memory", { agentName: agent.name, keyQuery: skillQuery });
      this.log(agent.name, "tool_observation", "Tool output from 'query_agent_memory':", memQuery);
      await delay(1000);

      // Step 4: Draft email
      const candidateName = searchResult.results[0]?.name || "Aarav Sharma";
      const candidateEmail = searchResult.results[0]?.email || "aarav.sharma@example.com";
      this.log(agent.name, "thought", `Top candidate found: ${candidateName} (${skillQuery}). Drafting a volunteer assignment email now.`);
      await delay(1200);

      const emailSubject = `Urgent Invitation: NayePankh NGO Volunteering Opportunity`;
      const emailBody = `Dear ${candidateName},\n\nWe saw you have excellent skills in ${skillQuery}. NayePankh is launching a new drive and we would love to have you coordinate this. Please let us know if your '${searchResult.results[0]?.availability || "Weekends"}' availability is still correct.\n\nBest regards,\nNayePankh Volunteer Cell`;

      this.log(agent.name, "tool_call", "Calling tool 'draft_email'...", { recipient: candidateEmail, subject: emailSubject, body: emailBody });
      const emailResult = await executeTool("draft_email", { recipient: candidateEmail, subject: emailSubject, body: emailBody });
      this.log(agent.name, "tool_observation", "Tool output from 'draft_email':", emailResult);
      await delay(1000);

      // Step 5: Memory Write
      this.log(agent.name, "tool_call", "Calling tool 'write_agent_memory'...", { agentName: agent.name, key: `${candidateName} task`, value: `Assigned task to coordinate ${skillQuery} activities.` });
      const memResult = await executeTool("write_agent_memory", { agentName: agent.name, key: `${candidateName} task`, value: `Assigned task to coordinate ${skillQuery} activities.` });
      this.log(agent.name, "tool_observation", "Tool output from 'write_agent_memory':", memResult);
      await delay(1000);

      // Step 6: Response
      this.log(agent.name, "thought", "Finished searching, drafted outreach and saved updates to long-term memory. Returning response.");
      await delay(1000);

      finalAnswer = `### 🤝 Volunteer Recruitment & Matching Report

I have checked the NayePankh volunteer logs and historical preferences for candidates skilled in **${skillQuery}**.

#### 🔍 Matching Results:
- Volunteers Found: **${searchResult.count}** matching profiles.
- **Primary Match**: **${candidateName}** (Availability: *${searchResult.results[0]?.availability}*)

#### 🧠 Memory Insights:
- Found **${memQuery.count}** memory entries regarding this search category.
- Preference note recalled: *"${memQuery.results[0]?.value || "No prior preference notes on file."}"*

#### 📧 Outreach Action:
- **Onboarding Email Drafted**: (Draft ID: \`${emailResult.draftId}\`) sent to \`${candidateEmail}\`.
- **Memory Updated**: Recorded that \`${candidateName}\` was reached out to for the drive.

---
*Generated by **Volunteer Matcher Agent** (Simulated)*`;

    } else if (agent.id === "campaign-planner" || promptLower.includes("campaign") || promptLower.includes("post") || promptLower.includes("social") || promptLower.includes("market") || promptLower.includes("plan")) {
      // 3. Campaign Planning Logic
      this.log(agent.name, "thought", "Loading NGO active statistics to construct an accurate progress report for our social campaign.");
      await delay(1200);

      // Step 2: Tool Call 1 (fetch_ngo_stats)
      this.log(agent.name, "tool_call", "Calling tool 'fetch_ngo_stats'...", {});
      const stats = await executeTool("fetch_ngo_stats", {});
      this.log(agent.name, "tool_observation", "Tool output from 'fetch_ngo_stats':", stats);
      await delay(1000);

      // Step 3: Tool Call 2 (generate_social_post)
      this.log(agent.name, "thought", "Generating a high-reach social media announcement post summarizing the NGO progress.");
      await delay(1200);

      const topic = prompt.includes("education") ? "Shiksha Slum Education Camp" : "Swasthya Health & Hygiene Camp";
      const socialContent = `We are proud to share our latest updates. NayePankh Foundation has now raised ₹${stats.stats.totalDonationsReceivedINR.toLocaleString()} to support local communities! Our active campaign '${topic}' is making massive strides. Join us as a volunteer or sponsor a child's kit today!`;
      
      this.log(agent.name, "tool_call", "Calling tool 'generate_social_post'...", { platform: "LinkedIn", topic, content: socialContent });
      const postResult = await executeTool("generate_social_post", { platform: "LinkedIn", topic, content: socialContent });
      this.log(agent.name, "tool_observation", "Tool output from 'generate_social_post':", postResult);
      await delay(1000);

      // Step 4: Memory Write
      this.log(agent.name, "tool_call", "Calling tool 'write_agent_memory'...", { agentName: agent.name, key: `Last campaign post topic`, value: `Published LinkedIn drive for ${topic} on ${new Date().toISOString().split("T")[0]}` });
      const memResult = await executeTool("write_agent_memory", { agentName: agent.name, key: `Last campaign post topic`, value: `Published LinkedIn drive for ${topic} on ${new Date().toISOString().split("T")[0]}` });
      this.log(agent.name, "tool_observation", "Tool output from 'write_agent_memory':", memResult);
      await delay(1000);

      // Step 5: Response
      this.log(agent.name, "thought", "Campaign draft created and logged. Preparing final response.");
      await delay(1000);

      finalAnswer = `### 📢 Campaign Planner Report

I have fetched our active database records and formatted an optimized social media outreach draft for our drives.

#### 📈 Active Metrics Retrieved:
- Active campaigns: **${stats.stats.activeCampaignsList.map(c => c.title).join(", ")}**
- Active volunteer count: **${stats.stats.totalVolunteersCount} volunteers**

#### 📝 Generated Social Media Post (LinkedIn):
\`\`\`text
${postResult.formattedPost}
\`\`\`

*This post draft has been automatically saved in our Outreach Logs for queueing.*

---
*Generated by **Campaign Planner Agent** (Simulated)*`;

    } else if (promptLower.includes("remember") || promptLower.includes("save") || promptLower.includes("forget")) {
      // 4. Custom Memory Operations Prompt
      const factMatch = prompt.match(/(?:remember that|save memory|remember)\s+([^,.]+)/i);
      const fact = factMatch ? factMatch[1] : prompt;

      this.log(agent.name, "thought", `The user wants to store a specific fact in my memory. Extracting fact: "${fact}"`);
      await delay(1000);

      const memoryKey = fact.substring(0, 15) + " key";
      this.log(agent.name, "tool_call", "Calling tool 'write_agent_memory'...", { agentName: agent.name, key: memoryKey, value: fact });
      const memResult = await executeTool("write_agent_memory", { agentName: agent.name, key: memoryKey, value: fact });
      this.log(agent.name, "tool_observation", "Tool output from 'write_agent_memory':", memResult);
      await delay(800);

      this.log(agent.name, "thought", "Fact stored successfully. Responding with verification.");
      
      finalAnswer = `### 🧠 Memory Stored Successfully

I have successfully recorded this fact into my long-term memory:
- **Key Reference**: \`${memoryKey}\`
- **Fact Recorded**: *"${fact}"*

I will utilize this information in future reasoning cycles when queried.

---
*Generated by **${agent.name}** (Simulated)*`;

    } else if (promptLower.includes("recall") || promptLower.includes("what do you know") || promptLower.includes("memory")) {
      // 5. Custom Memory Query
      const queryMatch = prompt.match(/(?:recall|know about|search memory for)\s+([^,.]+)/i);
      const queryKey = queryMatch ? queryMatch[1] : "preferences";

      this.log(agent.name, "thought", `User requested a search of my long-term memory logs. Searching key term: "${queryKey}"`);
      await delay(1000);

      this.log(agent.name, "tool_call", "Calling tool 'query_agent_memory'...", { agentName: agent.name, keyQuery: queryKey });
      const queryResult = await executeTool("query_agent_memory", { agentName: agent.name, keyQuery: queryKey });
      this.log(agent.name, "tool_observation", "Tool output from 'query_agent_memory':", queryResult);
      await delay(800);

      this.log(agent.name, "thought", "Memory retrieval complete. Preparing response.");

      let resultsList = queryResult.results.map(r => `- **${r.key}**: *${r.value}* (Saved: ${new Date(r.timestamp).toLocaleDateString()})`).join("\n");
      if (queryResult.count === 0) {
        resultsList = `*No memory entries matching "${queryKey}" found.*`;
      }

      finalAnswer = `### 🧠 Memory Retrieval Report

I searched my long-term database for associations matching **"${queryKey}"** and found **${queryResult.count}** records.

#### 🗃️ Recovered Memories:
${resultsList}

---
*Generated by **${agent.name}** (Simulated)*`;

    } else {
      // 6. Generic/Fallback Chat simulation
      this.log(agent.name, "thought", `The prompt is a general chat request. I will respond to the user based on my persona: "${agent.role}"`);
      await delay(1500);

      finalAnswer = `### Hello from ${agent.name}!

I am currently running in **Simulation Mode**. I am pre-loaded with access to NayePankh's volunteer lists, donation sheets, and outreach tools.

To trigger my agent reasoning loop and see me execute tools and update the database, try asking me something like:
- *"Show me the impact of a ₹10,000 donation from Rohan and send him an email."*
- *"Find a volunteer who knows about Medical and draft an invitation."*
- *"Help me plan our education campaign and write a LinkedIn post."*
- *"Remember that Rohit has a car for distribution."*

Let me know how I can support your NayePankh workflow automation today!

---
*Generated by **${agent.name}** (Simulated)*`;
    }

    this.log(agent.name, "response", "Simulation sequence completed.");
    return finalAnswer;
  }
}

export const agentEngine = new AgentEngine();
