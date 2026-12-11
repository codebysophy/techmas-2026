# Connect a real database

> **In one sentence:** today we move our goals out of a file on your laptop and into **Oracle Autonomous Database**, a real cloud database on your free OCI account, without changing a single line of Java.

## WHY MOVE?

H2 lives in a file next to your app. That's great for building and terrible for real life: when the app moves to a server on Day 20, that file doesn't come with it, and nobody backs it up.

A **cloud database** runs on its own computer in a data center, separate from the app. It gets backed up, it keeps running when your laptop is closed, and any copy of your app can reach it over the internet. **Autonomous** means Oracle handles the boring parts (patching, tuning, backups) for you.

## THE TRICK: PROFILES

We're not deleting H2. We keep it for quick local work and for tests, and add a second set of settings called a **profile**. A profile is a named group of settings that Spring only uses when you ask for it by name:

- no profile → H2 (like before)
- `oracle` profile → Oracle Autonomous Database

Same code, different settings. You'll use this same trick for dev vs. production at every job.

**How can the Java stay the same?** Because of a choice we made yesterday: our code only ever talks to JPA, never to the database directly. JPA writes the SQL, and it knows how to write it for H2 and for Oracle. So swapping the database underneath is a settings change, not a code change.

## WHAT WE'RE DOING TODAY

Most of today happens in the OCI Console, not in the editor. Six steps:

1. **Create the database** in your OCI account
2. **Download the wallet**: the files that let the app find the database and prove it's allowed in
3. **Make a user for the app**, so it doesn't log in as the administrator
4. **Add the Oracle driver**, so Java can speak to an Oracle database
5. **Add the profile**: the settings file that points at Oracle, with your password in a separate file that Git ignores
6. **Run it against Oracle** and see your goal in the cloud

## 1. CREATE THE DATABASE

Yesterday the database was a library inside our app, so there was nothing to set up. A cloud database is a separate machine, and it has to exist before we can connect to it.

In the OCI Console, in your `goal_tracker_2027` compartment:

1. **☰ Menu → Oracle AI Database → Autonomous AI Database → Create Autonomous AI Database**. (The menu also has a **Databases** group. That one is for other databases like MySQL, so skip it.)
2. **Display name** and **Database name:** `goals`
3. **Workload type:** Transaction Processing
4. Switch on **Always Free**. Double-check this one.
5. **Database version:** the newest one offered
6. **Password:** set one for the `ADMIN` user and save it somewhere safe like a password manager
7. **Network access:** Secure access from everywhere
8. Click **Create** and wait until it shows **Available** (a few minutes)

What the less obvious choices mean:

- **Transaction Processing** is for apps like ours: lots of small, quick reads and writes, like "save this goal" or "get goal 1". The other workload types are tuned for different jobs, like crunching huge reports.
- **Always Free** is what keeps this at $0. Without it, the database is billed.
- **`ADMIN`** is the user that can do anything in the database. We only use it for setup, in step 3.
- **Secure access from everywhere** means the database accepts connections from any network, including your home wifi, but only from someone holding the wallet from the next step.

## 2. DOWNLOAD THE WALLET

Your database is now reachable from the internet, so it needs a way to know who is allowed in. A password alone isn't enough for that. The **wallet** is a set of files that does two jobs: it tells your app *where* the database is, and it holds the security keys that prove the app is allowed to connect and that keep everything sent between them encrypted.

1. On your database's page, click **Database connection**
2. **Download wallet** (Instance wallet), give it a password, download the zip
3. Unzip it into a folder **outside your project**, like `~/wallets/goals`

⚠️ **Never put the wallet in your Git repo.** It's a key to your database. That's why it goes outside the project folder: a file that isn't in the project can't be committed by accident.

Inside you'll find `tnsnames.ora`. It's the address book: a plain text file listing the names your database can be reached by, like `goals_low`, `goals_medium`, `goals_high`. They all lead to the same database. The ending says how much of the database's power each connection gets, and `low` is plenty for an app with one user. We'll use `goals_low`.

## 3. MAKE A USER FOR THE APP

Your app shouldn't log in as `ADMIN`, the same way you don't give a house guest the master key. `ADMIN` can delete anything in the database. If our app's password ever leaked, or our code had a bad bug, we want the damage limited to the app's own tables. So the app gets its own user, with only the permissions it needs.

Database Actions has a form for this, with a hidden password box, so your password never appears on screen:

1. On your database's page, open **Database Actions → Database Users**. It signs you in as `ADMIN`. (If you land on the Database Actions home page instead, click the ☰ menu at the top left, and under **Administration** click **Database Users**.)
2. Click **+ Create User**.
3. **User Name:** `local_dev`
4. **Password:** pick one and type it in both boxes. It needs 12 to 30 characters, with an uppercase letter, a lowercase letter and a number, and no quote marks.
5. **Quota on tablespace DATA:** Unlimited
6. Leave **Graph**, **OML** and **Web Access** switched off.
7. Open the **Granted Roles** tab and tick **CONNECT** and **RESOURCE**.
8. Click **Create User**. You should see a "User Created" message, and `LOCAL_DEV` in the list.

What we just gave it:

- **A new user starts with nothing.** It can't even log in until it's given permission.
- **`CONNECT`** is permission to log in.
- **`RESOURCE`** lets it create things of its own, like tables and the counters behind their ids. That's what Spring does on startup.
- **The quota** lets it use storage space. Without it, `local_dev` could create a table but not put a single row in it.

A **role** is a named bundle of permissions, so we tick two boxes instead of handing them out one at a time. Everything `local_dev` creates belongs to `local_dev`. It can't see other users' data, create other users, or change the database's settings.

Save this password in your password manager too. You'll need it in step 5.

## 4. ADD THE ORACLE DRIVER

Every database speaks to programs in its own way. A **driver** is the translator between Java and one particular database. H2's driver came along with H2 yesterday. Oracle's is a separate library, so we add it.

In `pom.xml`, inside `<dependencies>`:

```xml
<dependency>
    <groupId>com.oracle.database.jdbc</groupId>
    <artifactId>ojdbc17</artifactId>
    <scope>runtime</scope>
</dependency>
<dependency>
    <groupId>com.oracle.database.security</groupId>
    <artifactId>oraclepki</artifactId>
    <scope>runtime</scope>
</dependency>
```

Save, and click **Yes** when VS Code asks to sync.

- `ojdbc17` is the driver itself.
- `oraclepki` lets the driver read the security keys in the wallet.

Both are `runtime`, like H2 yesterday, and for the same reason: the app needs them while it runs, but none of our Java files ever `import` them. The chain is now: our code → JPA → the Oracle driver → Oracle.

**Don't remove anything.** The H2 dependencies stay exactly as they are, `runtime` and all. Both databases' libraries sit in the project side by side, and the profile decides which one the app connects to.

## 5. ADD THE PROFILE

This is the second set of settings from the top of the page. It lives in its own file, and Spring finds it by its name: a file called `application-oracle.yaml` *is* the `oracle` profile.

The profile needs your database password, and the password must never reach GitHub. So it goes in a small file of its own that Git ignores, and the profile only refers to it by name.

**First, tell Git to skip the password file.** Do this before the file exists. Open `.gitignore` and add this at the bottom:

```
### Local settings: passwords and IDs, never commit them ###
local.properties
```

**Then save your password in it.** In the `goal-tracker` folder (next to `pom.xml`), create a file called `local.properties` with one line, using the password you gave `local_dev` in step 3:

```
DB_PASSWORD=the local_dev password
```

No quotes around it. In VS Code's file explorer, the file's name should now be greyed out. That's how you can tell Git is ignoring it.

**Then make the profile.** Right-click `src/main/resources` → **New File** → `application-oracle.yaml`, so it sits next to `application.yaml`, and paste:

```yaml
spring:
  config:
    import: optional:file:local.properties
  datasource:
    url: jdbc:oracle:thin:@goals_low?TNS_ADMIN=${user.home}/wallets/goals
    username: LOCAL_DEV
    password: ${DB_PASSWORD}
  h2:
    console:
      enabled: false
```

- **`import: optional:file:local.properties`** reads your `local.properties` when the `oracle` profile is on. `optional:` means the app still starts if the file isn't there.
- **`password: ${DB_PASSWORD}`** means "fill this in from `DB_PASSWORD`", which comes from `local.properties`. The password itself is never in this file, so this file is safe to commit. Later, when the app runs on a server, `DB_PASSWORD` will come from the server's settings instead, and this file won't change.
- **`url`**: the part after `TNS_ADMIN=` is the folder you unzipped the wallet into. `${user.home}` means your home folder, so on Mac and Linux this already points at `~/wallets/goals`. On Windows, replace it with the full path, written with forward slashes: `TNS_ADMIN=C:/wallets/goals`.

**How the two files work together.** When the `oracle` profile is on, Spring reads `application.yaml` first and then this file on top of it. Anything this file sets replaces the setting with the same name. Everything else stays as it was. So we only list what's different:

- `datasource` → `url` now points at Oracle instead of the H2 file.
- `username` and `password` are new. H2 on your laptop didn't need them. A database on the internet does.
- The H2 console is switched off, because there's no H2 to look at in this profile.

Settings like `ddl-auto: update` aren't repeated here, so they still apply. That's why Spring will create our tables in Oracle on the first start, the same way it did in H2.

**Reading the URL.** It has the same shape as yesterday's: `jdbc`, then which database (`oracle:thin`, the name of the driver from step 4), then where it is. The "where" has two parts: `goals_low`, the name from the wallet's address book, and `TNS_ADMIN`, the folder where that address book lives.

## 6. RUN IT AGAINST ORACLE

Everything is in place, but the app still starts with H2 unless we say otherwise. So we run it with the profile switched on.

**The app has to be able to reach the wallet folder.** The command below doesn't mention the wallet, because the profile does: it's the folder after `TNS_ADMIN=` in step 5. That folder has to exist at exactly that path on this computer, with `tnsnames.ora` directly inside it, not still zipped and not one folder deeper.

Stop the app if it's running. Then, in a terminal inside the project folder:

Mac / Linux:

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=oracle
```

Windows (PowerShell):

```powershell
.\mvnw spring-boot:run "-Dspring-boot.run.profiles=oracle"
```

It's the same command as always, with one addition at the end that switches the `oracle` profile on. Leave that part off and you're back on H2, which is also what the **Run** link in VS Code gives you.

**Check it worked.** Near the top of the startup lines, look for:

```
The following 1 profile is active: "oracle"
```

If it says `No active profile set` instead, the app is still on H2.

The Oracle database starts out empty. Your goals from yesterday are still in the H2 file, and they'll be there whenever you run without the profile. Add a goal with the same `curl` as Day 7:

```bash
curl -X POST localhost:8080/api/goals -H "Content-Type: application/json" -d '{"title":"Run a half marathon","why":"Prove I can finish hard things"}'
```

Then on your database's page, open **Database Actions → SQL**. That's a page for running SQL straight against your database, like the H2 console yesterday. Paste this and click ▶ **Run Statement**:

```sql
SELECT * FROM local_dev.goal;
```

Your goal, in a real cloud database. 🎉

**To see the tables themselves**, look at the **Navigator** on the left of the same page. It starts out showing `ADMIN`, which has none of our tables:

1. Click the first dropdown, the one showing `ADMIN`, and pick `LOCAL_DEV`.
2. Make sure the second dropdown says **Tables**.

`GOAL` and `CHECK_IN` appear in the list. Click the arrow next to one to see its columns.

If `LOCAL_DEV` has no tables, the app hasn't connected to Oracle yet. Go back and look for the `profile is active` line in the startup output.

Two things to notice:

- **We never created that table.** Spring did it on startup, because of `ddl-auto: update`. It made `check_in` too.
- **It's `local_dev.goal`, not just `goal`.** In Oracle, tables belong to the user who created them. You're signed in as `ADMIN`, looking at a table that belongs to `local_dev`, so you say whose it is.

And the claim from the top of the page held: the same curl, the same API, the same Java, with a different database underneath.

## IF IT DOESN'T WORK

- **`ORA-12263 … tnsnames.ora`:** the folder after `TNS_ADMIN=` in `application-oracle.yaml` is wrong. It should be the folder that *contains* `tnsnames.ora`.
- **`ORA-01017 invalid credential or not authorized`:** check `DB_PASSWORD` in `local.properties`, and that you created the `local_dev` user in step 3. You get the same error when the app doesn't find the password at all: `local.properties` has to be in the `goal-tracker` folder, next to `pom.xml`, with the line spelled exactly `DB_PASSWORD=...`.
- **It works, but your goal isn't in Oracle:** the profile isn't on, so the app saved it to H2. Look for the `profile is active` line in the startup output.
- **It hangs, then times out:** your network may block port 1522. Try another network, or check **Network access** on the database.
- **Database shows "Stopped":** Always Free databases stop after 7 days without use. Click **Start**.

## ✅ CHECKPOINT

- [ ] An Always Free Autonomous Database called `goals`
- [ ] Wallet unzipped **outside** your project
- [ ] A `local_dev` user
- [ ] Your password in `local.properties`, and `local.properties` in `.gitignore`
- [ ] The app runs with the `oracle` profile and your goal shows up in Database Actions

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow the app starts doing something with all those check-ins: streaks.
