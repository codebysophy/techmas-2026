// Builds a real HTML page for every day whose door has opened anywhere in the world,
// so search engines and AI crawlers (which mostly don't run JavaScript) can read it.
//   docs/day/<n>-<slug>/index.html   one page per day: text, video, title, description, structured data
//   docs/sitemap.xml                 every page worth indexing
//   docs/index.html                  the door grid and course data between the build: markers
// Titles and unlock rules come from docs/assets/days.js, so nothing is defined twice.
// Run: npm install --no-save --no-package-lock --prefix .github marked@12 highlight.js@11 && node .github/build_pages.cjs

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");
const hljs = require("highlight.js");

// Colour code blocks while building, so the pages need no extra JavaScript.
// Only blocks that name a language (```java) are coloured; plain ``` blocks stay as they are.
// The colours themselves live in docs/assets/style.css under "code colours".
marked.use({
  renderer: {
    code(code, info) {
      const lang = (info || "").trim().split(/\s+/)[0];
      if (!lang || !hljs.getLanguage(lang)) return false; // let marked render it the usual way
      return `<pre><code class="hljs language-${lang}">${hljs.highlight(code, { language: lang }).value}</code></pre>\n`;
    },
  },
});

const DOCS = path.join(__dirname, "..", "docs");
const SITE = "https://codebysophy.github.io/techmas-2026/";
const AUTHOR = {
  "@type": "Person",
  name: "Sophy",
  alternateName: "@codebysophy",
  url: "https://www.tiktok.com/@codebysophy",
  sameAs: ["https://www.youtube.com/@codebysophy", "https://www.tiktok.com/@codebysophy", "https://github.com/codebysophy"],
};
const COURSE_DESC = "A free 25-day build: plan, code and deploy a live 2027 goal tracker with Java, Spring Boot, AI and Oracle Cloud by Christmas.";

// Load days.js as the browser would (it only needs location for ?preview).
const ctx = { location: { search: "" }, URLSearchParams };
vm.runInNewContext(fs.readFileSync(path.join(DOCS, "assets", "days.js"), "utf8") + ";this.TECHMAS = TECHMAS;", ctx);
const T = ctx.TECHMAS;
const videos = (() => { try { return JSON.parse(fs.readFileSync(path.join(DOCS, "assets", "videos.json"), "utf8")); } catch { return {}; } })();

// A door opens at local midnight, and the first midnight on Earth is at UTC+14.
const openSomewhere = n => Date.now() >= Date.UTC(T.YEAR, 11, n) - 14 * 3600e3;
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const text = h => h.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const ytId = url => (url.match(/(?:shorts\/|watch\?v=|youtu\.be\/|embed\/)([\w-]{11})/) || [])[1];
const ld = obj => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

const built = [];
for (let n = 1; n <= 25; n++) {
  if (!openSomewhere(n)) break;
  const day = T.days[n - 1];
  const url = SITE + T.slug(n);
  const mdFile = path.join(DOCS, "days", `day-${T.pad(n)}.md`);
  const hasMd = fs.existsSync(mdFile);

  let intro = `<h1>${esc(day.t)}</h1>`, body = "<p>Today's resource is being wrapped. Check back in a bit 🎁</p>", desc = COURSE_DESC;
  if (hasMd) {
    let html = marked.parse(fs.readFileSync(mdFile, "utf8").replaceAll("{{REPO}}", T.REPO));
    html = html.replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
    const cut = html.indexOf("<h2");
    [intro, body] = cut < 0 ? [html, ""] : [html.slice(0, cut), html.slice(cut)];
    const quote = intro.match(/<blockquote>([\s\S]*?)<\/blockquote>/) || intro.match(/<p>([\s\S]*?)<\/p>/);
    if (quote) desc = text(quote[1]).replace(/^In one sentence:\s*/i, "");
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
  }

  const v = day.v || videos[n]?.v;
  const vid = v && ytId(v);
  const thumb = vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : null;
  const player = v ? `<aside class="video" id="video">${T.embedUrl(v) ? `<div class="player"><iframe src="${T.embedUrl(v)}" title="Day ${n} video: ${esc(day.t)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>` : ""}${day.ig
    ? `<a href="${esc(day.ig)}" target="_blank" rel="noopener">💬 COMMENT TECHMAS ON INSTAGRAM</a>`
    : `<a href="${esc(v)}" target="_blank" rel="noopener">▶ WATCH TODAY'S VIDEO</a>`}</aside>` : "";

  const title = `Day ${n}: ${day.t} · Techmas 2026`;
  const data = [{
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: `Day ${n}: ${day.t}`,
    description: desc,
    url,
    inLanguage: "en",
    learningResourceType: "Lesson",
    isAccessibleForFree: true,
    position: n,
    author: AUTHOR,
    isPartOf: { "@type": "Course", name: "Techmas 2026", url: SITE, description: COURSE_DESC, provider: AUTHOR },
    ...(vid && {
      video: {
        "@type": "VideoObject",
        name: videos[n]?.title || `Day ${n}: ${day.t}`,
        description: desc,
        thumbnailUrl: thumb,
        embedUrl: `https://www.youtube.com/embed/${vid}`,
        contentUrl: v,
        ...(videos[n]?.published && { uploadDate: videos[n].published }),
      },
    }),
  }, {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Techmas 2026", item: SITE },
      { "@type": "ListItem", position: 2, name: `Day ${n}: ${day.t}`, item: url },
    ],
  }];

  const prev = n > 1 ? `<a href="../${T.slug(n - 1).split("/")[1]}/">← DAY ${n - 1}</a>` : "<span></span>";
  const next = n < 25 ? `<a id="next" href="../${T.slug(n + 1).split("/")[1]}/" hidden>DAY ${n + 1} →</a>` : "<span></span>";

  const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  ${hasMd ? "" : '<meta name="robots" content="noindex">\n  '}<link rel="canonical" href="${url}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Techmas 2026">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${url}">
  ${thumb ? `<meta property="og:image" content="${thumb}">\n  ` : ""}<meta name="twitter:card" content="${thumb ? "summary_large_image" : "summary"}">
  <link rel="stylesheet" href="../../assets/style.css">
  ${ld(data)}
</head>
<body>
  <main class="wrap">
    <a class="back" id="back" href="../../">← ALL DAYS</a>
    <div class="dayhead"><span class="tag">DAY ${n} / 25</span></div>
    <div class="daybody${player ? " has-video" : ""}" id="daybody">
      <article id="intro">${intro}</article>
      ${player}
      <article id="content">${body}</article>
    </div>
    <nav class="pager">${prev}${next}</nav>
  </main>

  <script src="../../assets/days.js"></script>
  <script>
    // Same reveal as the calendar: until this door opens on the visitor's own clock, show the lock.
    const n = ${n};
    if (TECHMAS.preview) {
      document.getElementById("back").href += "?preview=1";
      document.querySelectorAll(".pager a").forEach(a => a.href += "?preview=1");
    }
    if (n < 25 && TECHMAS.isOpen(n + 1)) document.getElementById("next").hidden = false;
    if (!TECHMAS.isOpen(n)) {
      document.getElementById("daybody").innerHTML = \`<article><div class="lockbox"><div class="n">\${n}</div>
        <p><b>This door opens December \${n}.</b></p>
        <p>Come back then, or start from <a href="../\${TECHMAS.slug(1).split("/")[1]}/">Day 1</a>.</p></div></article>\`;
    }
  </script>
</body>
</html>
`;
  const dir = path.join(DOCS, T.slug(n));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), page);
  built.push({ n, url, hasMd, title: day.t, desc });
  console.log(`Day ${n}: ${T.slug(n)}${hasMd ? "" : "  (no content yet, noindex)"}`);
}

// Sitemap: the calendar plus every day page with real content.
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(DOCS, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}</loc><lastmod>${today}</lastmod></url>
${built.filter(b => b.hasMd).map(b => `  <url><loc>${b.url}</loc></url>`).join("\n")}
</urlset>
`);

// Calendar page: plain links to every built day (the script redraws them for visitors) and the course data.
const indexFile = path.join(DOCS, "index.html");
let index = fs.readFileSync(indexFile, "utf8");
const between = (tag, html) => {
  const re = new RegExp(`(<!-- build:${tag} -->)[\\s\\S]*?(<!-- /build:${tag} -->)`);
  if (!re.test(index)) throw new Error(`index.html is missing <!-- build:${tag} --> markers`);
  index = index.replace(re, `$1\n${html}\n    $2`);
};
between("doors", built.map(b => `      <a class="door open" href="${T.slug(b.n)}"><span class="n">${b.n}</span><span class="t">${esc(b.title)}</span></a>`).join("\n"));
between("data", "  " + ld({
  "@context": "https://schema.org",
  "@type": "Course",
  name: "Techmas 2026",
  description: COURSE_DESC,
  url: SITE,
  inLanguage: "en",
  isAccessibleForFree: true,
  provider: AUTHOR,
  author: AUTHOR,
  hasPart: built.filter(b => b.hasMd).map(b => ({ "@type": "LearningResource", position: b.n, name: `Day ${b.n}: ${b.title}`, url: b.url, description: b.desc })),
}));
fs.writeFileSync(indexFile, index);
console.log(`${built.length} day page(s), sitemap.xml, index.html updated`);
