// tools.js
// Definitions and execution logic for the tools that AI agents can invoke.
import { db } from "./mockDb.js";

export const tools = [
  {
    schema: {
      name: "fetch_ngo_stats",
      description: "Retrieve high-level statistics and active campaigns for NayePankh Foundation.",
      parameters: {
        type: "OBJECT",
        properties: {},
        required: []
      }
    },
    execute: async () => {
      const volunteers = db.getVolunteers();
      const donations = db.getDonations();
      const campaigns = db.getCampaigns();

      const totalDonations = donations.reduce((sum, d) => sum + d.amount, 0);
      const activeCampaigns = campaigns.filter(c => c.status === "Active");
      
      return {
        success: true,
        stats: {
          totalVolunteersCount: volunteers.length,
          totalDonationsReceivedINR: totalDonations,
          campaignsCount: campaigns.length,
          activeCampaignsList: activeCampaigns.map(c => ({
            id: c.id,
            title: c.title,
            target: c.target,
            raised: c.raised,
            description: c.description
          }))
        }
      };
    }
  },
  {
    schema: {
      name: "search_volunteers",
      description: "Search for volunteers registered with NayePankh who possess specific skills or by name.",
      parameters: {
        type: "OBJECT",
        properties: {
          skill: {
            type: "STRING",
            description: "The skill keyword to search for (e.g., 'Teaching', 'Medical', 'Graphic Design', 'Logistics')"
          }
        },
        required: ["skill"]
      }
    },
    execute: async ({ skill }) => {
      const results = db.searchVolunteers(skill);
      return {
        success: true,
        query: skill,
        count: results.length,
        results: results.map(v => ({
          id: v.id,
          name: v.name,
          email: v.email,
          skills: v.skills,
          availability: v.availability,
          assignedTask: v.assignedTask
        }))
      };
    }
  },
  {
    schema: {
      name: "calculate_impact",
      description: "Calculate the tangible community impact of a donation amount in Indian Rupees (INR).",
      parameters: {
        type: "OBJECT",
        properties: {
          amount: {
            type: "NUMBER",
            description: "The donation amount in INR (e.g., 5000, 10000)"
          }
        },
        required: ["amount"]
      }
    },
    execute: async ({ amount }) => {
      const amt = Number(amount);
      if (isNaN(amt) || amt <= 0) {
        return { success: false, error: "Invalid donation amount." };
      }

      // Calculations based on actual NGO operations
      // ₹1000 = 1 child's education + school bag + study kit for 1 month
      // ₹500 = 1 hygiene kit (sanitary pads, soap, sanitizer, dental kit) for 2 girls
      // ₹200 = 5 wholesome hot meals for homeless individuals
      
      const educationMonths = Math.floor(amt / 1000);
      const hygieneKits = Math.floor(amt / 250); // ₹250 per kit
      const meals = Math.floor(amt / 40); // ₹40 per meal

      let breakdown = [];
      if (educationMonths > 0) {
        breakdown.push(`Provide education, books, and school kits for ${educationMonths} underprivileged child(ren) for a full month.`);
      }
      if (hygieneKits > 0) {
        breakdown.push(`Distribute sanitary hygiene and health kits to ${hygieneKits} young girls in underprivileged communities.`);
      }
      if (meals > 0) {
        breakdown.push(`Serve ${meals} nutritious hot meals to daily wage earners and families in resettlement clusters.`);
      }

      return {
        success: true,
        amount: amt,
        impactSummary: `A contribution of ₹${amt} can support: ` + breakdown.join(" OR "),
        itemsBreakdown: {
          educationForChildrenMonths: educationMonths,
          hygieneKitsDistributed: hygieneKits,
          nutritiousMealsServed: meals
        }
      };
    }
  },
  {
    schema: {
      name: "draft_email",
      description: "Draft a professional email communication for volunteer outreach, donor appreciation, or newsletters.",
      parameters: {
        type: "OBJECT",
        properties: {
          recipient: {
            type: "STRING",
            description: "Email address of the recipient"
          },
          subject: {
            type: "STRING",
            description: "Email subject line"
          },
          body: {
            type: "STRING",
            description: "Detailed email body text"
          }
        },
        required: ["recipient", "subject", "body"]
      }
    },
    execute: async ({ recipient, subject, body }) => {
      // Add email to outreach database table
      const log = db.logOutreach("Email", recipient, subject, body);
      return {
        success: true,
        message: "Email successfully drafted and logged in Outreach Logs.",
        draftId: log.id,
        recipient,
        subject,
        preview: body.substring(0, 150) + (body.length > 150 ? "..." : "")
      };
    }
  },
  {
    schema: {
      name: "generate_social_post",
      description: "Format a structured post ready for social media platforms (Facebook, Instagram, LinkedIn).",
      parameters: {
        type: "OBJECT",
        properties: {
          platform: {
            type: "STRING",
            description: "The social platform (e.g., 'LinkedIn', 'Instagram', 'Twitter')"
          },
          topic: {
            type: "STRING",
            description: "The primary topic of the post (e.g., 'Shiksha Education Drive progress', 'Hygiene Kit Distribution call for volunteers')"
          },
          content: {
            type: "STRING",
            description: "The main body text of the announcement"
          }
        },
        required: ["platform", "topic", "content"]
      }
    },
    execute: async ({ platform, topic, content }) => {
      let hashtags = "#NayePankhFoundation #SocialImpact #NGOIndia #MakeADifference";
      if (topic.toLowerCase().includes("education") || topic.toLowerCase().includes("shiksha")) {
        hashtags += " #EducationForAll #UnderprivilegedChildren #ShikshaDrive";
      } else if (topic.toLowerCase().includes("health") || topic.toLowerCase().includes("hygiene") || topic.toLowerCase().includes("swasthya")) {
        hashtags += " #HealthAndHygiene #WomenEmpowerment #SanitationCamp";
      } else if (topic.toLowerCase().includes("food") || topic.toLowerCase().includes("aahar")) {
        hashtags += " #ZeroHunger #FoodDistribution #EndHunger";
      }

      const formattedPost = `📢 [NayePankh on ${platform}] - ${topic.toUpperCase()}\n\n${content}\n\n🤝 Support NayePankh Foundation's efforts today.\n\n${hashtags}`;
      
      // Also log it as outreach
      db.logOutreach(`Social (${platform})`, "Public feed", `Topic: ${topic}`, formattedPost);

      return {
        success: true,
        platform,
        topic,
        formattedPost
      };
    }
  },
  {
    schema: {
      name: "write_agent_memory",
      description: "Store crucial information in the agent's long-term memory to retrieve in future conversations.",
      parameters: {
        type: "OBJECT",
        properties: {
          agentName: {
            type: "STRING",
            description: "The name of the agent writing this memory"
          },
          key: {
            type: "STRING",
            description: "Memory identifier key (e.g., 'Aarav Sharma availability', 'Rohan Mehta project preference')"
          },
          value: {
            type: "STRING",
            description: "The factual statement or content to remember"
          }
        },
        required: ["agentName", "key", "value"]
      }
    },
    execute: async ({ agentName, key, value }) => {
      db.writeMemory(agentName, key, value);
      return {
        success: true,
        message: `Saved to memory for agent '${agentName}': '${key}' = '${value}'`
      };
    }
  },
  {
    schema: {
      name: "query_agent_memory",
      description: "Search the agent's long-term memory for previously recorded facts.",
      parameters: {
        type: "OBJECT",
        properties: {
          agentName: {
            type: "STRING",
            description: "The name of the agent querying memory"
          },
          keyQuery: {
            type: "STRING",
            description: "Keyword search term to retrieve matching memories"
          }
        },
        required: ["agentName", "keyQuery"]
      }
    },
    execute: async ({ agentName, keyQuery }) => {
      const results = db.queryMemory(agentName, keyQuery);
      return {
        success: true,
        query: keyQuery,
        count: results.length,
        results: results.map(r => ({
          key: r.key,
          value: r.value,
          timestamp: r.timestamp
        }))
      };
    }
  }
];

export const getToolSchemaList = () => tools.map(t => t.schema);

export const executeTool = async (name, args) => {
  const tool = tools.find(t => t.schema.name === name);
  if (!tool) {
    throw new Error(`Tool '${name}' not found.`);
  }
  return await tool.execute(args);
};
