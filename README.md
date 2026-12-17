# Techmas 2026 🎄

Build a 2027 goal tracker with Java, AI and Oracle Cloud, and have it live by Christmas.

**Start here:** https://codebysophy.github.io/techmas-2026/

This repo is the advent calendar site (served from `/docs`). Each day's resource is in `docs/days/day-XX.md`.

## How the site works

There's no server code. It's a **static site**: plain files that GitHub Pages serves. A daily GitHub Action builds each day's page so search engines and AI tools can read it, and the visitor's browser handles the door locks.

```
docs/
├── index.html        ← the calendar page
├── day.html          ← old ?d=N links + ?preview=1 (renders any day live)
├── day/
│   ├── 3-sketch-the-system/index.html  ← built page for each opened day
│   └── ...
├── sitemap.xml       ← built: every opened day
├── assets/
│   ├── days.js       ← the "engine": titles + unlock rules
│   ├── videos.json   ← built: each day's YouTube Short
│   └── style.css     ← all the colors and fonts
└── days/
    ├── day-01.md     ← the content for each day
    └── ...
```

- **`assets/days.js` is the engine.** It holds the 25 titles and the unlock rule: door N opens when the visitor's date is December N, 2026 or later. Change a title here and it changes everywhere.
- **`index.html`** loops through the 25 days, asks `days.js` whether each one is open, and draws a door for each: clickable if open, locked if not.
- **`day/<n>-<title>/`** is a real HTML page for each day, built from `days/day-XX.md` with the [marked](https://marked.js.org/) library by `.github/build_pages.cjs`. It has the full text, the video, its own title and description, and structured data, so search engines and AI tools (which mostly don't run JavaScript) can read it. If the visitor's door isn't open yet, the page shows the lock instead.
- **`day.html`** sends old `day.html?d=3` links to the day's page. With `?preview=1` it renders any day straight from its Markdown, including days not built yet.
- **The Action** (`.github/workflows/update-videos.yml`) runs daily at 10:00 UTC, the first midnight on Earth, so each page exists before anyone's door opens. It also runs whenever a day file or `days.js` is pushed. It finds new videos, rebuilds the pages, `sitemap.xml` and the calendar's links, and commits the result.
- **GitHub Pages** republishes the `docs/` folder on every push to `main`. Nothing to run or pay for.

### Things to know

- **Doors unlock at the visitor's local midnight**, using their device's date. Someone in Australia gets each door a few hours before someone in the US.
- **The lock is a reveal, not security.** The Markdown files are public in this repo, and a day's page can be read at its address from the first midnight on Earth.
- **A door can open before its content exists.** If `day-XX.md` hasn't been pushed yet, the page shows "being wrapped, check back soon" and asks search engines not to index it.
- **Preview every door** by adding `?preview=1` to the URL.
- **Opening `index.html` straight from disk won't load day pages**, because browsers block loading local files. To test locally, run:

  ```bash
  python3 -m http.server 8000 --directory docs
  ```

  then open http://localhost:8000.

### Adding a day

1. Write `docs/days/day-XX.md`. Use `{{REPO}}` anywhere you want the GitHub link.
2. Commit and push. The Action rebuilds the page, so it's live in a couple of minutes, and the door opens on its date.
3. Post the YouTube Short with "This is Day N of Techmas" in its description. A GitHub Action (`.github/workflows/update-videos.yml`) checks the channel once a day (2am Pacific) and puts it on the day's page. To add it sooner, go to **Actions → Update videos and pages → Run workflow**. A `v:` set by hand in `days.js` overrides it.

**The app's code lives in its own repo:** [codebysophy/goal-tracker](https://github.com/codebysophy/goal-tracker)
- `main`: the code so far. New code is added as the days go, so people can compare against it or catch up.

The goal tracker is a code sample: it's there to teach the series, not to be run as a production app. Use it as a starting point for your own projects.
