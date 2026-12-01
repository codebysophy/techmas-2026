// Single source of truth for the calendar. Edit titles here.
// Door N unlocks at local midnight on December N of YEAR.
const TECHMAS = {
  YEAR: 2026,
  REPO: "https://github.com/codebysophy/techmas-2026",
  days: [
    { t: "What we're building", w: 1 },
    { t: "From idea to user stories", w: 1 },
    { t: "Sketch the system", w: 1 },
    { t: "Set up your dev environment", w: 1 },
    { t: "Tour OCI Always Free", w: 1 },
    { t: "Hello, Spring Boot", w: 2 },
    { t: "REST APIs", w: 2 },
    { t: "Data modeling", w: 2 },
    { t: "Connect a real database", w: 2 },
    { t: "Streaks & progress", w: 2 },
    { t: "Testing with JUnit", w: 2 },
    { t: "How LLMs work", w: 3 },
    { t: "Java + OCI Generative AI", w: 3 },
    { t: "Prompting: goal → milestones", w: 3 },
    { t: "Embeddings & vector search", w: 3 },
    { t: "AI guardrails", w: 3 },
    { t: "No-code day: talk to your data", w: 3 },
    { t: "Web pages with Thymeleaf", w: 4 },
    { t: "Auth & secrets", w: 4 },
    { t: "Docker", w: 4 },
    { t: "Deploy to OCI", w: 4 },
    { t: "CI/CD", w: 4 },
    { t: "Logging & monitoring", w: 4 },
    { t: "What changes at scale", w: 4 },
    { t: "Launch + make it yours", w: 4 },
  ],

  // ?preview=1 unlocks everything (for you, not your audience)
  preview: new URLSearchParams(location.search).has("preview"),

  unlockDate(n) { return new Date(this.YEAR, 11, n, 0, 0, 0); },
  isOpen(n) { return this.preview || new Date() >= this.unlockDate(n); },
  isToday(n) {
    const now = new Date();
    return now.getFullYear() === this.YEAR && now.getMonth() === 11 && now.getDate() === n;
  },
  pad(n) { return String(n).padStart(2, "0"); },
};
