// mockDb.js
// Holds the local state of volunteers, donations, campaigns, and memory log data, syncs with localStorage.

const INITIAL_VOLUNTEERS = [
  { id: "v1", name: "Aarav Sharma", email: "aarav.sharma@example.com", skills: ["Teaching", "Mathematics", "Mentoring"], availability: "Weekends", assignedTask: "None" },
  { id: "v2", name: "Pooja Patel", email: "pooja.patel@example.com", skills: ["Medical", "Nursing", "Health & Hygiene"], availability: "Weekdays", assignedTask: "None" },
  { id: "v3", name: "Kabir Singh", email: "kabir.singh@example.com", skills: ["Social Media", "Graphic Design", "Content Creation"], availability: "Flexible", assignedTask: "None" },
  { id: "v4", name: "Sneha Reddy", email: "sneha.reddy@example.com", skills: ["Logistics", "Event Planning", "Distribution"], availability: "Weekends", assignedTask: "None" },
  { id: "v5", name: "Amit Gupta", email: "amit.gupta@example.com", skills: ["Teaching", "English", "Computers"], availability: "Saturdays", assignedTask: "None" }
];

const INITIAL_DONATIONS = [
  { id: "d1", donorName: "Rohan Mehta", email: "rohan.mehta@example.com", amount: 5000, date: "2026-06-01", thanked: false },
  { id: "d2", donorName: "Dr. Anjali Sen", email: "anjali.sen@example.com", amount: 15000, date: "2026-06-05", thanked: true },
  { id: "d3", donorName: "Vikram Malhotra", email: "vikram.m@example.com", amount: 2500, date: "2026-06-08", thanked: false },
  { id: "d4", donorName: "Aditi Rao", email: "aditi.rao@example.com", amount: 1200, date: "2026-06-12", thanked: false },
  { id: "d5", donorName: "Tech Solutions Corp", email: "csr@techsolutions.example.com", amount: 50000, date: "2026-06-10", thanked: true }
];

const INITIAL_CAMPAIGNS = [
  { id: "c1", title: "Shiksha Education Drive", target: 100000, raised: 65000, status: "Active", activeVolunteers: 2, description: "Providing education and study materials to underprivileged children in Delhi slums." },
  { id: "c2", title: "Swasthya Health & Hygiene Camp", target: 75000, raised: 32000, status: "Active", activeVolunteers: 1, description: "Distributing hygiene kits and conducting medical checkup camps in rural clusters." },
  { id: "c3", title: "Annapurna Food Distribution", target: 50000, raised: 51200, status: "Completed", activeVolunteers: 4, description: "Distributing dry rations and hot meals to daily wage laborers and families." }
];

const INITIAL_MEMORIES = [
  { id: "m1", agentName: "Volunteer Matcher", key: "Aarav Sharma preferences", value: "Aarav has tutoring experience and prefers math/science topics for middle schoolers.", timestamp: "2026-06-13T10:00:00Z" },
  { id: "m2", agentName: "Donation Concierge", key: "Rohan Mehta request", value: "Rohan asked for a tax exemption certificate and prefers updates on education projects.", timestamp: "2026-06-13T11:15:00Z" }
];

const INITIAL_OUTREACH_LOGS = [
  { id: "l1", type: "Email", recipient: "rohan.mehta@example.com", subject: "Thank You for Your Donation - NayePankh Foundation", body: "Dear Rohan, Thank you for donating INR 5000. Your donation will support 5 children's education for a month...", timestamp: "2026-06-13T12:00:00Z" }
];

class MockDatabase {
  constructor() {
    this.init();
  }

  init() {
    if (!localStorage.getItem("np_volunteers")) {
      localStorage.setItem("np_volunteers", JSON.stringify(INITIAL_VOLUNTEERS));
    }
    if (!localStorage.getItem("np_donations")) {
      localStorage.setItem("np_donations", JSON.stringify(INITIAL_DONATIONS));
    }
    if (!localStorage.getItem("np_campaigns")) {
      localStorage.setItem("np_campaigns", JSON.stringify(INITIAL_CAMPAIGNS));
    }
    if (!localStorage.getItem("np_memories")) {
      localStorage.setItem("np_memories", JSON.stringify(INITIAL_MEMORIES));
    }
    if (!localStorage.getItem("np_outreach")) {
      localStorage.setItem("np_outreach", JSON.stringify(INITIAL_OUTREACH_LOGS));
    }
  }

  getTable(name) {
    const data = localStorage.getItem(`np_${name}`);
    return data ? JSON.parse(data) : [];
  }

  saveTable(name, data) {
    localStorage.setItem(`np_${name}`, JSON.stringify(data));
    // Dispatch event to notify UI that DB changed
    window.dispatchEvent(new CustomEvent("db-updated", { detail: { table: name } }));
  }

  // --- Helper Operations ---
  
  // Volunteers
  getVolunteers() {
    return this.getTable("volunteers");
  }
  
  searchVolunteers(skillQuery) {
    const vols = this.getVolunteers();
    const query = skillQuery.toLowerCase();
    return vols.filter(v => 
      v.skills.some(s => s.toLowerCase().includes(query)) ||
      v.name.toLowerCase().includes(query)
    );
  }
  
  assignVolunteerTask(volunteerId, taskName) {
    const vols = this.getVolunteers();
    const idx = vols.findIndex(v => v.id === volunteerId);
    if (idx !== -1) {
      vols[idx].assignedTask = taskName;
      this.saveTable("volunteers", vols);
      return vols[idx];
    }
    return null;
  }

  // Donations
  getDonations() {
    return this.getTable("donations");
  }
  
  addDonation(donorName, email, amount) {
    const donations = this.getDonations();
    const newDonation = {
      id: "d" + (donations.length + 1),
      donorName,
      email,
      amount: Number(amount),
      date: new Date().toISOString().split("T")[0],
      thanked: false
    };
    donations.push(newDonation);
    this.saveTable("donations", donations);
    return newDonation;
  }
  
  markDonationThanked(donationId) {
    const donations = this.getDonations();
    const idx = donations.findIndex(d => d.id === donationId);
    if (idx !== -1) {
      donations[idx].thanked = true;
      this.saveTable("donations", donations);
      return donations[idx];
    }
    return null;
  }

  // Campaigns
  getCampaigns() {
    return this.getTable("campaigns");
  }
  
  updateCampaignRaised(campaignId, amount) {
    const campaigns = this.getCampaigns();
    const idx = campaigns.findIndex(c => c.id === campaignId);
    if (idx !== -1) {
      campaigns[idx].raised += Number(amount);
      if (campaigns[idx].raised >= campaigns[idx].target) {
        campaigns[idx].status = "Completed";
      }
      this.saveTable("campaigns", campaigns);
      return campaigns[idx];
    }
    return null;
  }

  // Long-term Memories
  getMemories() {
    return this.getTable("memories");
  }

  writeMemory(agentName, key, value) {
    const memories = this.getMemories();
    const idx = memories.findIndex(m => m.agentName === agentName && m.key.toLowerCase() === key.toLowerCase());
    
    const now = new Date().toISOString();
    if (idx !== -1) {
      memories[idx].value = value;
      memories[idx].timestamp = now;
    } else {
      memories.push({
        id: "m" + (memories.length + 1),
        agentName,
        key,
        value,
        timestamp: now
      });
    }
    this.saveTable("memories", memories);
  }

  queryMemory(agentName, keyQuery) {
    const memories = this.getMemories();
    const query = keyQuery.toLowerCase();
    return memories.filter(m => 
      m.agentName === agentName && 
      (m.key.toLowerCase().includes(query) || m.value.toLowerCase().includes(query))
    );
  }

  // Outreach Logs (Generated Emails, etc.)
  getOutreachLogs() {
    return this.getTable("outreach");
  }

  logOutreach(type, recipient, subject, body) {
    const logs = this.getOutreachLogs();
    const newLog = {
      id: "l" + (logs.length + 1),
      type,
      recipient,
      subject,
      body,
      timestamp: new Date().toISOString()
    };
    logs.push(newLog);
    this.saveTable("outreach", logs);
    return newLog;
  }

  resetDatabase() {
    localStorage.removeItem("np_volunteers");
    localStorage.removeItem("np_donations");
    localStorage.removeItem("np_campaigns");
    localStorage.removeItem("np_memories");
    localStorage.removeItem("np_outreach");
    this.init();
    window.dispatchEvent(new CustomEvent("db-updated", { detail: { table: "all" } }));
  }
}

export const db = new MockDatabase();
