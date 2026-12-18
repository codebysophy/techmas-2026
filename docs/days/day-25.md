# Launch + make it yours

> **In one sentence:** you planned, built, tested and shipped a real AI app in 25 days. Today you check it's ready, put your own 2027 goal in it, and make it yours.

## LOOK WHAT YOU BUILT

On Day 2 we wrote eight user stories. Every one of them now works, on your phone, from anywhere:

| # | User story | Built on |
|---|---|---|
| 1 | **Add a goal**, so I can stop keeping it in my head | Days 7–9 |
| 2 | **AI breaks my goal into milestones**, so it feels less overwhelming | Days 13–14 |
| 3 | **Check in weekly**, so I stay accountable | Days 8–9 |
| 4 | **See my streak and progress**, so I stay motivated | Day 10 |
| 5 | **A weekly nudge from an AI coach**, so I know what to do next | Days 16–17 |
| 6 | **Search my past check-ins**, so I can spot patterns | Day 15 |
| 7 | **My goals are private**, so only I can see them | Day 21 |
| 8 | **Use it from any device**, so I can check in anywhere | Days 18–21 |

And the things no user story asked for, which are most of what makes it a real app rather than a demo:

- **Tests** that run on every push (Days 11 and 22)
- **Guardrails around the AI**: checking what goes in and what comes out, and a fallback when it fails (Days 16–17)
- **No secrets in the code** (Days 9 and 19)
- **A container** that runs the same everywhere (Day 19)
- **A server** with no web ports open, and AI access with no key file (Day 20)
- **Deploys on every push**, only when the tests pass (Day 22)
- **Logs, a health check and an alert** (Day 23)
- **A plan for scale**: what breaks first with a million users, and the fix for each (Day 24)

---

## LAUNCH CHECKLIST

Go through these against your **live** app, not your laptop:

- [ ] **The last push has a green ✅** on GitHub, and the deploy job ran.
- [ ] **It opens on your phone on mobile data**, at your `https://goal-tracker....ts.net` address, and doesn't open on a device without Tailscale.
- [ ] **No secrets in the repo.** Run Day 19's `git log -S` check one more time.
- [ ] **Your `goal-tracker-down` alarm says `OK`**, and your OCI budget alert is still on.
- [ ] **A README** that says what the app is, how to run it, and has a screenshot. Take one on your phone: it's what people look at first.

## SET YOUR 2027 GOAL

This is what the whole month was for. Open the app on your phone, and:

1. **Add your real 2027 goal**, with a real "why". The "why" is what the AI plans from, and what you'll read in March when it gets hard.
2. **Plan my year.** Read the 12 milestones. If one doesn't fit, that's fine: the plan is a starting point.
3. **Do your first check-in.** January 1st is a week away, but this week counts too.

Then add it to your home screen, and come back every week. The streak is on Day 10's side.

Want to share it? Screenshot your milestones. The app itself stays private.

## MAKE IT YOURS

Some ideas, easiest first, with the days whose skills each one uses:

| Idea | What you'd change | Days |
|---|---|---|
| **Give the coach a personality**: a drill sergeant, a cheerleader, your favourite fictional mentor | The rules in `NudgePrompt` | 16–17 |
| **A dark mode** | `style.css`, with `prefers-color-scheme: dark` | 18 |
| **A progress chart**: on-track weeks per month | A new section in `goal.html`, from data you already have | 10, 18 |
| **Mark milestones as done** from the goal page | A form, a `PageController` method, and the `done` column that's waiting in the table | 14, 18 |
| **The weekly nudge by email**, every Monday | A scheduled job (`@Scheduled`) and an email service | 16, 23 |
| **More than one user**, each with their own goals | A login, an owner on every goal, and every query asking for one owner's goals. A good moment to start Flyway migrations | 21, 24 |

### Swap "goals" for something else

On Day 1 we said the goal tracker is a **skeleton**: a database, an API, an AI connection, a server in the cloud, and a deploy pipeline. You can hang a different app on it. Say you want a **workout tracker** instead:

1. **The data** (Day 8): `Goal` becomes `Workout plan`, check-ins stay check-ins ("did you train this week?"), and milestones become monthly training blocks. Rename the classes and fields, and Hibernate makes the new tables, as it did on Day 8.
2. **The AI** (Days 14 and 16): change the rules in `MilestonePlanner` and `NudgePrompt`. "Break this goal into 12 monthly milestones" becomes "plan 12 monthly training blocks for this person". The guardrails stay exactly as they are.
3. **The pages** (Day 18): change the words in the templates.
4. **Everything else stays**: the tests (with new names), Docker, the server, Tailscale, CI/CD, logs and alerts.

Recipes, books, savings, a language you're learning: anything you'd do a little of every week fits the same shape. The fastest way to start is your own user stories, from Day 2.

## PUT IT ON YOUR CV

A one-line description, to adapt:

> **2027 Goal Tracker:** a full-stack AI app that turns a yearly goal into monthly milestones and coaches you weekly. Java 27, Spring Boot, Oracle Autonomous Database, OCI Generative AI.

And three bullet points, in the "what you did, and what it achieved" shape:

- Built a Spring Boot REST API and server-rendered web app with JPA and 44 automated tests, on Oracle Autonomous Database.
- Integrated OCI Generative AI with Spring AI for milestone planning, weekly coaching and semantic search over notes (embeddings and vector search), with input and output guardrails, timeouts, caching and a fallback.
- Deployed it with Docker to an OCI Ampere server, with CI/CD in GitHub Actions, no public web ports, key-free cloud access (instance principals), health checks and alerting.

Link the repo. Someone reading your CV can open your code, read the tests, and see the green ✅, which says more than the bullet points.

## ✅ CHECKPOINT

- [ ] Everything on the launch checklist
- [ ] Your 2027 goal is in the app, with milestones and a first check-in
- [ ] You picked one thing to make it yours

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

**Merry Techmas! 🎄** You built a real app, in the open, in 25 days. Show people what you made: tag [@codebysophy](https://www.tiktok.com/@codebysophy) so I can see it. See you in 2027.
