// workflowDesigner.js
// Configures and manages multi-agent sequential execution pipelines.
import { agentEngine } from "./agentEngine.js";

export const PRECONFIGURED_WORKFLOWS = [
  {
    id: "donation-drive-launch",
    title: "Donation Campaign & Marketing Launch",
    description: "Orchestrate an outreach campaign for a health drive: retrieve stats, draft a social announcement, calculate donor impact, and recruit medical volunteers.",
    steps: [
      {
        stepIndex: 1,
        agentId: "campaign-planner",
        task: "Check NGO stats and draft a LinkedIn social media announcement for our active Swasthya Health & Hygiene Camp to boost local interest."
      },
      {
        stepIndex: 2,
        agentId: "donation-concierge",
        task: "Calculate the community impact of a ₹15,000 donation pledge for this health drive, draft a formal appreciation letter to Dr. Anjali Sen, and save the preferences in memory."
      },
      {
        stepIndex: 3,
        agentId: "volunteer-matcher",
        task: "Look up volunteers registered under NayePankh with 'Medical' or 'Hygiene' skills, select the best candidate, and draft an onboarding invitation to lead this hygiene camp."
      }
    ]
  },
  {
    id: "volunteer-recruitment-drive",
    title: "Volunteer Intake & Donor Appeal Chain",
    description: "Automate volunteer onboarding and launch a matching financial sponsorship drive.",
    steps: [
      {
        stepIndex: 1,
        agentId: "volunteer-matcher",
        task: "Search for teaching volunteers in our database, select a candidate, draft a tutoring invitation, and record the assignment in long-term memory."
      },
      {
        stepIndex: 2,
        agentId: "campaign-planner",
        task: "Check our education drive stats, draft a social media post highlighting that we are onboarding tutors, and invite further applications."
      },
      {
        stepIndex: 3,
        agentId: "donation-concierge",
        task: "Draft a targeted donor newsletter explaining that a contribution of ₹2,000 can sponsor education supplies for 2 children under this tutoring system."
      }
    ]
  }
];

export class WorkflowExecutor {
  constructor() {
    this.stepChangeCallback = null;
  }

  setStepChangeCallback(callback) {
    this.stepChangeCallback = callback;
  }

  async executeWorkflow(workflowId, apiKey = "") {
    const workflow = PRECONFIGURED_WORKFLOWS.find(w => w.id === workflowId);
    if (!workflow) {
      throw new Error(`Workflow with ID ${workflowId} not found.`);
    }

    const results = [];
    let cumulativeContext = "Workflow Initial Input Triggered.";

    for (let i = 0; i < workflow.steps.length; i++) {
      const step = workflow.steps[i];
      
      if (this.stepChangeCallback) {
        this.stepChangeCallback({
          status: "started",
          stepIndex: step.stepIndex,
          agentId: step.agentId,
          task: step.task
        });
      }

      // Construct prompt feeding in context from previous agents
      const prompt = `You are executing Step ${step.stepIndex} of the workflow "${workflow.title}".
Your Task: ${step.task}

---
CONTEXT RECEIVED FROM PREVIOUS WORKFLOW AGENT STEPS:
${cumulativeContext}

Provide your response for this step, executing the required tool actions.`;

      // Execute Agent
      const agentResponseText = await agentEngine.runAgent(step.agentId, prompt, [], apiKey);

      results.push({
        stepIndex: step.stepIndex,
        agentId: step.agentId,
        task: step.task,
        output: agentResponseText
      });

      // Accumulate output to pass down the chain
      cumulativeContext += `\n\n--- [Output from Step ${step.stepIndex} (Agent ID: ${step.agentId})] ---\n${agentResponseText}`;

      if (this.stepChangeCallback) {
        this.stepChangeCallback({
          status: "completed",
          stepIndex: step.stepIndex,
          agentId: step.agentId,
          output: agentResponseText
        });
      }
      
      // Artificial delay between agents for visual spacing
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    return results;
  }
}

export const workflowExecutor = new WorkflowExecutor();
