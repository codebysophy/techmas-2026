# Techmas 2026 🎄

Build a 2027 goal tracker with Java, AI and Oracle Cloud, and have it live by Christmas.

**Start here:** https://codebysophy.github.io/techmas-2026/

This repo is the advent calendar site (served from `/docs`). Each day's resource is in `docs/days/day-XX.md`.

## How the site works

There's no server code. It's a **static site**: plain files that GitHub Pages serves, and all the logic runs in the visitor's browser.

```
docs/
├── index.html        ← the calendar page
├── day.html          ← one page used for all 25 days
├── assets/
│   ├── days.js       ← the "engine": titles + unlock rules
│   └── style.css     ← all the colors and fonts
└── days/
    ├── day-01.md     ← the content for each day
    └── ...
```

- **`assets/days.js` is the engine.** It holds the 25 titles and the unlock rule: door N opens when the visitor's date is December N, 2026 or later. Change a title here and it changes everywhere.
- **`index.html`** loops through the 25 days, asks `days.js` whether each one is open, and draws a door for each: clickable if open, locked if not.
- **`day.html`** is a single template for every day. Opening `day.html?d=3` reads the `3` from the URL, checks that Day 3 is unlocked, loads `days/day-03.md`, and turns the Markdown into styled HTML with the [marked](https://marked.js.org/) library.
- **GitHub Pages** republishes the `docs/` folder on every push to `main`. Nothing to run or pay for.

### Things to know

- **Doors unlock at the visitor's local midnight**, using their device's date. Someone in Australia gets each door a few hours before someone in the US.
- **The lock is a reveal, not security.** The Markdown files are public in this repo.
- **A door can open before its page exists.** If `day-XX.md` hasn't been pushed yet, the page shows "being wrapped, check back soon."
- **Preview every door** by adding `?preview=1` to the URL.
- **Opening `index.html` straight from disk won't load day pages**, because browsers block loading local files. To test locally, run:

  ```bash
  python3 -m http.server 8000 --directory docs
  ```

  then open http://localhost:8000.

### Adding a day

1. Write `docs/days/day-XX.md`. Use `{{REPO}}` anywhere you want the GitHub link.
2. Commit and push. It's live in a minute or two, and the door opens on its date.
3. Post the YouTube Short with "This is Day N of Techmas" in its description. A GitHub Action (`.github/workflows/update-videos.yml`) checks the channel once a day at midnight Pacific and adds it to `docs/assets/videos.json`, which puts it on the day's page. To add it sooner, go to **Actions → Update videos → Run workflow**. A `v:` set by hand in `days.js` overrides it.

**The app's code lives in its own repo:** [codebysophy/goal-tracker](https://github.com/codebysophy/goal-tracker)
- `day-XX` branches: code checkpoints, so you can catch up from any day
- `main`: the finished template
