// Single source of truth for the calendar. Edit titles here.
// Door N unlocks at local midnight on December N of YEAR.
// Videos: v = the link embedded on the day page (YouTube Short best, TikTok works),
//         ig = that day's Instagram reel, where "comment TECHMAS" triggers the DM.
//         YouTube videos whose description says "Day N of Techmas" are added automatically
//         (a daily GitHub Action writes them to assets/videos.json). A v set here wins.
const TECHMAS = {
  YEAR: 2026,
  REPO: "https://github.com/codebysophy/goal-tracker",  // public app code (this repo is private)
  days: [
    { t: "What we're building", w: 1, v: "https://youtube.com/shorts/gJ-p0VaJD7E" },
    { t: "Write a good spec", w: 1 },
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
  // Each day's page: day/3-sketch-the-system/ (built by .github/build_pages.cjs).
  slug(n) {
    return `day/${n}-${this.days[n - 1].t.toLowerCase().replace(/['’]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}/`;
  },

  // Fills in v from assets/videos.json for days without one, then calls done().
  loadVideos(done) {
    fetch("assets/videos.json", { cache: "no-cache" })
      .then(r => (r.ok ? r.json() : {}))
      .then(found => this.days.forEach((d, i) => { if (!d.v && found[i + 1]) d.v = found[i + 1].v; }))
      .catch(() => {})
      .finally(done);
  },

  // Turns a video link into an embeddable player URL (null = just link to it).
  embedUrl(url) {
    let m;
    if ((m = url.match(/tiktok\.com\/.*\/video\/(\d+)/))) return `https://www.tiktok.com/player/v1/${m[1]}?description=1&rel=0`;
    if ((m = url.match(/(?:youtube\.com\/(?:shorts\/|watch\?v=)|youtu\.be\/)([\w-]{11})/))) return `https://www.youtube.com/embed/${m[1]}`;
    if ((m = url.match(/instagram\.com\/(?:reel|p)\/([\w-]+)/))) return `https://www.instagram.com/reel/${m[1]}/embed`;
    return null;
  },
};
