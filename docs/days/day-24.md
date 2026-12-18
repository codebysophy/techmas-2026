# What changes at scale

> **In one sentence:** our app works well for one person on one server. Today we walk through what breaks first if a million people show up on January 1st, and the usual fix for each, which is exactly what system design interviews ask about. There's no code today: the goal tracker stays as it is.

## JANUARY 1ST, 9AM

Imagine the goal tracker goes viral on New Year's Eve. On January 1st, a million people sign up to set their 2027 goals, all at once. Walk through the four boxes from Day 3, and ask of each one: what breaks first?

| What breaks | Why | The usual fix |
|---|---|---|
| **One server** | One machine. If it's busy, everyone waits. If it's down, everyone's down | More copies of the app behind a **load balancer** |
| **Logins** | Tailscale lets only your devices in, and everyone who gets in sees the same goals | Users inside the app: each goal has an owner, and every query asks for one owner's goals |
| **AI calls** | Each one takes seconds and costs money | **Cache** answers that can be reused, call the AI in the **background**, and limit how often each person can ask |
| **The database** | Every page asks it questions | **Indexes**, and a database that grows with the load |
| **Vector search** | Comparing against every vector gets slower with every check-in | A **vector index** |
| **Changing the tables** | `ddl-auto: update` changes the tables when the app starts, with no review and no history | **Migrations**: every change is a numbered SQL file, run once, in order |

### One server → many, behind a load balancer

Our app runs on one small Ampere server. It can serve a lot of people, but not a million at once. The fix is to run **many copies** of the same container, on many servers, with a **load balancer** in front: one address that spreads the requests across the copies. If one copy crashes, the others carry on. OCI has a **Load Balancer** service for this, and for many containers, **OKE** (OCI's Kubernetes) starts, stops and replaces them for you.

This only works because the app keeps nothing important on its own server: the goals are in the database. That's worth checking in any design. And there's one thing we **do** keep on the server: the nudge cache in `NudgeService` (Day 17) is a map in the app's memory. With ten copies, each has its own cache, and a user can get ten AI calls a day instead of one. The fix is a cache that all copies share, like **Redis**, or a table in the database.

### Logins → users with their own goals

Today, nothing in our code knows who's using it, because Tailscale only lets you in. With a million users, every controller has to know who each request is from. Every goal gets an **owner** column, and every query becomes "this user's goals", never "all goals". Forgetting that `where` in one query is one of the most common, and most serious, bugs in real apps: one user sees another's data.

### AI calls → cache, background, limits

A nudge takes a few seconds, and each call costs money. At scale:

- **Cache:** a nudge is already reused for the same facts on the same day. That's the biggest saving, as long as the cache is shared.
- **Background:** instead of making the page wait, make each user's nudge once a week, overnight, and save it. The page just reads it.
- **Limits:** cap how often each user can ask, so one person (or one bug) can't run up the bill.

### The database → indexes, and room to grow

Every query our repositories run should be able to use an **index**: a sorted list of values that lets the database jump to the right rows instead of reading every row. Our two lookups already have one, without us asking: the unique rules on `check_in (goal_id, week_of)` and `milestone (goal_id, month_number)` each come with an index, and both start with `goal_id`, which is exactly what we search by.

The database itself can grow too. **Autonomous Database** can **auto-scale**: it uses more processing power when it's busy, up to a limit you set, and you pay for what you use.

### Vector search → a vector index

On Day 15 we set `index-type: NONE`: every search compares the question with **every** stored note. With a few hundred notes that takes no time. With a hundred million it's far too slow. A **vector index** (Oracle supports **HNSW** and **IVF**) finds the nearest notes without checking them all. It's very slightly less exact, which is almost always a good trade.

### Changing the tables → migrations

Since Day 8, Hibernate has made our tables (`ddl-auto: update`): when the app starts, it compares the entities with the tables and adds whatever's missing. That's great while learning. In a real product it's risky:

- **No review.** A typo in an entity changes the production database the next time it starts, and nobody saw the change first.
- **It only adds.** It never renames, removes or fixes a column, and it can't move data from an old shape to a new one.
- **No history.** Nothing records which changes were made, when, or in which order. A new database can't be built the same way as the old one.
- **Many servers at once.** Ten copies starting together would all try to change the same tables at the same moment.

The fix is **migrations**: each change to the tables is a small SQL file with a version number, kept in git with the code. A tool runs each file **once**, in order, and remembers which ones it ran, in a table of its own.

---

## WHAT FLYWAY WOULD LOOK LIKE

We don't add migrations to the goal tracker. For one person's app, `ddl-auto: update` is fine, and it stays. But this is the fix you'd make first in a real product, so here's what it looks like.

**Flyway** is the most common migration tool for Java. Spring Boot runs it for you when the app starts: before anything else touches the database, Flyway checks which migrations are new, and runs them.

### The files

Each change is a small SQL file in the project, under `src/main/resources/db/migration/`:

```
V1__create_tables.sql
V2__milestone_month_1_to_12.sql
```

The name says what it is: `V2` is **version 2**, then two underscores, then a description. Flyway runs them in version order.

`V1` would create the tables exactly as Hibernate made them on Day 8. `V2` would be the first real change. On Day 14, `MilestonePlanner` started checking every month is between 1 and 12, but that's a check in one piece of Java, and other code could skip it. A rule **in the database** applies to every row, whatever writes it:

```sql
alter table milestone add constraint milestone_month_1_to_12 check (month_number between 1 and 12);
```

### What happens when the app starts

1. Flyway looks for its own table, **`flyway_schema_history`**: its record of every migration it has run, with a checksum of each file.
2. It runs the files that aren't in that record yet, in order, and adds them to it.
3. Hibernate switches from `ddl-auto: update` to **`validate`**: it no longer changes the tables, it only checks they match the entities, and refuses to start if they don't. Forget a migration, and you find out the moment the app starts, not when a user saves something.

Every database ends up the same, built the same way: your laptop's, the tests', and production. And every change has been reviewed in a pull request, like the code.

**A database that already has tables**, like yours, would be **baselined**: Flyway writes down "this one is at version 1 already", skips `V1`, and carries on from `V2`.

### The golden rule

Once a migration has run anywhere that matters, **never edit it**. Flyway compares each file with the checksum it saved, and refuses to start if one has changed. To change something, write the next file, `V3__...`.

## HOW COMPANIES SHIP

Our deploys from Day 22 work like this: the tests pass, GitHub connects to the server with a key that can only run `deploy.sh`, and the server builds and swaps the container. Companies keep the same idea, tests pass and the new version goes live by itself, but swap most of the parts for stronger ones:

| Ours | A typical company |
|---|---|
| GitHub **connects to the server** over SSH and runs `deploy.sh` | Nobody connects to a server to deploy. CI pushes the new image to a **container registry** (OCI's is **OCIR**, GitHub's is **GHCR**), and the platform, often **Kubernetes**, **pulls** it and swaps it in |
| The server **builds** the image from the code | The image is **built once**, in CI, and tagged with the commit, like `goal-tracker:3ddd512`. That exact image goes to testing, then to production. Rolling back means running the previous tag |
| A **private key** saved in GitHub's secrets | **No saved keys.** GitHub proves who it is to the cloud with **OIDC**, and gets permissions that expire after a few minutes. There's nothing to leak |
| The secrets in `~/goal-tracker.env` on the server | A **secrets manager** (**OCI Vault**, AWS Secrets Manager, HashiCorp Vault). The app asks for them when it starts, and every request is logged |
| One copy of the app: a few seconds of downtime on each deploy | Many copies behind a load balancer. **Rolling** deploys start the new copies, check their health, then stop the old ones, and **roll back** by themselves if the health checks fail |
| A push to `main` goes straight to live | **Staging first**, then production, often with a required **approval**. Every change goes through a **pull request** that someone else reviews |
| Port 22 open to the internet, for our key only | Often **no SSH at all**, or only through a **bastion** (OCI Bastion, AWS Session Manager) that records every session |
| The server and network made by commands we typed | **Infrastructure as code**, usually **Terraform**: the whole setup is files in git, reviewed and repeatable |

Each row on the right is one more service to set up, learn and pay for. For one person's app, ours is the right trade: simple, free, and still safe. But the right-hand column is what interviewers expect you to know about.

## WHAT WE'D DO DIFFERENTLY FROM DAY 1

Looking back over the month, honestly:

**What we'd keep:**

- **One app, one database.** No microservices, no message queues. For one team and one product, one app is far easier to build, test and run. Split it only when a real problem forces you to.
- **Tests from the start**, and running them on every push.
- **Guardrails around the AI**: never trusting its answer, and always having a fallback.

**What we'd start sooner:**

- **Migrations from the first table.** We used `ddl-auto: update` to keep the early days simple. In a real product, starting with Flyway on Day 8 would mean every change to the tables, from the very first, is a reviewed file in git.
- **An owner on every goal from the first table**, if there was ever going to be more than one user. Adding it later means changing every query, and filling in the owner for every row that already exists.

## INTERVIEW BONUS

"Design a goal tracker for 10 million users" is a real kind of interview question, and you've just built one. A good answer follows the same path as this month:

1. **Requirements first** (Day 2): what can a user do? How many users, and how often do they check in? Weekly check-ins from 10 million users is only about 17 a second on average, but January 1st is not average.
2. **The boxes** (Day 3): frontend, backend, database, AI. Draw them, and the arrows between them.
3. **The data** (Day 8): goals, check-ins, milestones, and an owner on each.
4. **What breaks at scale**: the table at the top of this page, one row at a time, with the fix.
5. **Trade-offs**: for every fix, say what it costs. A shared cache is one more thing to run, background nudges can be a week old, and a vector index is slightly less exact.

Interviewers care less about the "right" answer than about how you reason from requirements to choices. You now have a real project to reason from.

## ✅ CHECKPOINT

- [ ] You can name what breaks first at scale, and the usual fix, for each of the four boxes
- [ ] You can explain what a database migration is, and why real products use them instead of `ddl-auto: update`
- [ ] You can walk through "design a goal tracker for 10 million users", from requirements to trade-offs
- [ ] You can explain how a company's deploys differ from ours, and why

Tomorrow: launch day. 🎄
