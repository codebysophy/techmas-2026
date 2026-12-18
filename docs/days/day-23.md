# Logging & monitoring

> **In one sentence:** **logs** tell you what happened, a **health check** tells you whether the app is OK right now, and an **alert** tells you when to look, so you find out something broke before you open the app and it doesn't load.

## WHY

The app is on a server you never look at. Say "Plan my year" takes a minute one evening, or the nudge is suddenly always the fallback, or the server restarted at 3am and the app didn't come back. On your laptop you'd see it in the terminal. On the server, nobody's watching.

Today we fix that in three layers:

| | Answers | Where |
|---|---|---|
| **Logs** | What happened, and when? | `docker logs` on the server |
| **Health check** | Is the app OK right now? | `/actuator/health` |
| **Alert** | Should I go and look? | An email when the health check stops passing |

---

## WHAT WE'RE BUILDING TODAY

1. **Log lines that help:** how long the AI took, and when it fell back
2. **Logs on the server:** reading them, and keeping them from filling the disk
3. **A health check** with Spring Boot Actuator
4. **An alert** that emails you when the app is down

## 1. LOG LINES THAT HELP

We've been logging since Day 14. `MilestonePlanner`, `CheckInSearch` and `NudgeService` each write a `WARN` line when something goes wrong, like:

```
WARN ... NudgeService : Nudge for goal 1: no answer after 10000 ms
```

What's missing is the normal case. If every nudge is slow but just under the timeout, nothing is logged. So we add one `INFO` line when the AI is used, with how long it took.

**Log levels**, from most to least serious:

| Level | Means | Example |
|---|---|---|
| `ERROR` | Something broke and needs fixing | The database is unreachable |
| `WARN` | Something went wrong, and the app handled it | The AI timed out, so we sent the fallback |
| `INFO` | Something normal, worth a line | A plan was made, in 4,213 ms |
| `DEBUG` | Detail, for when you're hunting a problem | Every request's headers |

A useful line says **what happened**, **to what** (an id), and **how long** or **why**. The goal's id is enough to find it. The goal's title or a check-in note isn't needed, so it doesn't go in.

**What never goes in a log:** passwords, keys, and the user's own words, like check-in notes. Logs get copied around, kept for weeks, and read by people fixing problems. Story 7 says the goals are private, and that includes the logs.

### First, take the user's words out

Three of our `WARN` lines break that rule today. When the model's answer fails our checks, they print the answer itself, and an answer can repeat the goal's title or quote a check-in note:

| Class | Prints |
|---|---|
| `MilestonePlanner` | The answer that wasn't valid JSON, and the plan that failed our checks |
| `NudgeService` | The nudge that failed our checks |

That detail is useful when you, the developer, are fixing a prompt on your laptop. It isn't useful on the server. So each line splits in two: a `WARN` that says **what** went wrong, which always prints, and a `DEBUG` line with the answer, which only prints when you ask for it.

In `MilestonePlanner`, in `plan(...)`, the old line in the `catch`:

```java
            log.warn("Milestone answer for goal {} wasn't valid JSON: {}", goal.getId(), e.getMessage());
```

The new lines:

```java
            log.warn("Milestone answer for goal {} wasn't valid JSON", goal.getId());
            log.debug("The answer for goal {}: {}", goal.getId(), e.getMessage());
```

And in step 3, the old line:

```java
            log.warn("Milestone answer for goal {} failed our checks: {}", goal.getId(), plan);
```

The new lines:

```java
            log.warn("Milestone answer for goal {} failed our checks", goal.getId());
            log.debug("The answer for goal {}: {}", goal.getId(), plan);
```

In `NudgeService`, in `nudge(...)`, at the end of step 4, the old line:

```java
            log.warn("Nudge for goal {} failed our checks ({}): {}", goal.getId(), problem.get(), answer);
```

The new lines:

```java
            log.warn("Nudge for goal {} failed our checks ({})", goal.getId(), problem.get());
            log.debug("The answer for goal {}: {}", goal.getId(), answer);
```

The reason in brackets stays: it comes from `NudgeCheck`, and it's our own text, like `too long: 812 characters`, never the user's.

Spring Boot prints `INFO` and above, so the `DEBUG` lines stay silent on the server and on your laptop. To see them while you work on a prompt, start the app on your laptop with:

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=ai -Dspring-boot.run.arguments=--logging.level.com.techmas.goal_tracker=debug
```

That turns on `DEBUG` for our own classes, for this run only. Nothing in the settings files changes, so the server never prints them.

### Time it: `MilestonePlanner`

In `src/main/java/com/techmas/goal_tracker/milestone/MilestonePlanner.java`, in `plan(...)`, add one line before `MilestonePlan plan;`:

```java
        long start = System.nanoTime();
        MilestonePlan plan;
```

And one line before `return plan.milestones();` at the end of the method:

```java
        log.info("Planned 12 milestones for goal {} in {} ms", goal.getId(), (System.nanoTime() - start) / 1_000_000);
        return plan.milestones();
```

- **`System.nanoTime()`** is a clock made for measuring how long something takes. It counts in nanoseconds, so we divide by `1_000_000` to get milliseconds. (The `_` is only there to make the number readable. Java ignores it.)
- **`{}`** is a blank that the logger fills in with the next value: first the id, then the time. That's the same as on Day 14, and it's better than gluing strings together with `+`, because the logger only builds the text if the line is actually going to be printed.

### Time it: `NudgeService`

In `src/main/java/com/techmas/goal_tracker/coach/NudgeService.java`, in `nudge(...)`, step 3 asks the model. Time it. The old lines:

```java
        String facts = NudgePrompt.facts(goal, progress, recent, milestone, today);
        Optional<Reply> reply = ask(facts, goal.getId());
```

The new lines:

```java
        String facts = NudgePrompt.facts(goal, progress, recent, milestone, today);
        long start = System.nanoTime();
        Optional<Reply> reply = ask(facts, goal.getId());
        long ms = (System.nanoTime() - start) / 1_000_000;
```

In step 4, log the AI nudge before it's returned. The old lines:

```java
                saved.put(goal.getId(), new Saved(today, nudge));
                return nudge;
```

The new lines:

```java
                saved.put(goal.getId(), new Saved(today, nudge));
                log.info("Nudge for goal {} from the AI in {} ms", goal.getId(), ms);
                return nudge;
```

And in step 5, log the fallback. The old lines:

```java
        // 5. FAILURE: anything went wrong → the plain nudge. The user always gets something.
        return new Nudge(FallbackNudge.write(progress, milestone), "fallback", basedOn);
```

The new lines:

```java
        // 5. FAILURE: anything went wrong → the plain nudge. The user always gets something.
        log.info("Nudge for goal {}: sent the fallback after {} ms", goal.getId(), ms);
        return new Nudge(FallbackNudge.write(progress, milestone), "fallback", basedOn);
```

A nudge from the cache (step 2) isn't logged: nothing happened, and the page might be loaded many times a day.

With AI switched off (no `ai` profile), every goal page logs the fallback line, `after 0 ms`: nothing was asked, so nothing was waited for. On the server, with AI on, a fallback line means something went wrong.

Now every nudge leaves one line: from the AI and how fast, or the fallback. And if it fell back, the `WARN` line just above it says why.

## 2. LOGS ON THE SERVER

Everything the app prints goes to Docker, which keeps it. On the server:

```bash
docker logs --since 24h goal-tracker | grep -E "WARN|ERROR|Nudge|Planned"
```

- **`--since 24h`**: only the last day.
- **`grep -E "WARN|ERROR|Nudge|Planned"`**: only the lines with one of those words.

And to watch it live while you use the app on your phone:

```bash
docker logs -f --since 1m goal-tracker
```

### Turn the noise down

On Day 7 we set `web: debug` in `application.yaml`, so you could watch every request arrive. On the server that's a lot of lines nobody reads. Turn it down **for the server only**, with one more line in `~/goal-tracker.env`:

```
LOGGING_LEVEL_WEB=info
```

It's `logging.level.web` from the yaml, written as an environment variable, like `SPRING_PROFILES_ACTIVE`. On your laptop, you keep `debug`.

### Keep the logs from filling the disk

By default, Docker keeps every line, forever. A server that runs for a year can fill its disk with logs, and then everything stops. In `~/deploy.sh` on the server, add two lines to the `docker run` command:

```bash
docker run -d --name goal-tracker --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  --env-file ~/goal-tracker.env \
  -v ~/wallets/goals:/root/wallets/goals:ro \
  --log-opt max-size=10m \
  --log-opt max-file=3 \
  goal-tracker
```

Docker now keeps at most three files of 10 MB each, and deletes the oldest. That's still weeks of lines for this app.

## 3. A HEALTH CHECK

**Spring Boot Actuator** adds ready-made endpoints that tell you about the running app. The one we want is `/actuator/health`: it checks the app is running **and** that it can reach the database, and answers `UP` or `DOWN`.

In `pom.xml`, add it next to the other starters:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-actuator</artifactId>
</dependency>
```

At the end of `src/main/resources/application.yaml`, above `logging:`:

```yaml
management:
  endpoint:
    health:
      # List each check (database, disk space) with its status, but no details.
      show-components: always
```

Restart the app and try it:

```bash
curl localhost:8080/actuator/health
```

```json
{"components":{"db":{"status":"UP"},"diskSpace":{"status":"UP"},"livenessState":{"status":"UP"},"ping":{"status":"UP"},"readinessState":{"status":"UP"},"ssl":{"status":"UP"}},"groups":["liveness","readiness"],"status":"UP"}
```

The last `"status"` is the one that matters: it's `UP` only if every check above it is. `db` means Actuator asked the database a simple question and got an answer.

**Actuator has many other endpoints**: settings, metrics, even the environment variables. By default, `health` is the **only** one on the web, and we keep it that way. The others would show things you don't want shown, like the names of all your settings and environment variables.

### Test it

**New file:** `src/test/java/com/techmas/goal_tracker/health/HealthTest.java`:

```java
package com.techmas.goal_tracker.health;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class HealthTest {

    @Autowired
    MockMvc mvc;

    @Test
    @DisplayName("GET /actuator/health → UP")
    void healthIsUp() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    @DisplayName("Only health is on the web: /actuator/env → 404")
    void otherEndpointsAreHidden() throws Exception {
        mvc.perform(get("/actuator/env"))
                .andExpect(status().isNotFound());
    }
}
```

The second test guards the rule from above: if someone ever puts every endpoint on the web, the build fails. (The tests read `src/test/resources/application.yaml` instead of the main one, so `show-components` doesn't apply there. That's why the first test only checks the overall `status`.)

```bash
./mvnw test
```

44 tests, all passing. Commit and push: with yesterday's CI/CD, the server gets Actuator a few minutes later. That deploy runs your new `~/deploy.sh`, so the log limits and `LOGGING_LEVEL_WEB` from step 2 apply too.

## 4. AN ALERT WHEN IT'S DOWN

The usual way to watch an app is a service that visits it every few minutes and emails you if it doesn't answer. But nothing on the internet can reach our app: that's the point of Day 21.

So we turn it around. **The server** checks itself every five minutes, and if the app is healthy, it sends a "still alive" signal to **OCI Monitoring**. An **OCI alarm** watches for that signal. If it stops, for any reason (the app is down, the database is unreachable, or the whole server is off), the alarm emails you. This is called a **dead man's switch**.

Everything stays in your OCI account, inside the free tier. Four parts:

1. **A topic** that emails you
2. **Permission** for the server to send the signal
3. **The signal**, from the server, every five minutes
4. **The alarm**, when the signal stops

Steps 1, 2 and 4 run in your **laptop** terminal, with `$C` and `$TENANCY` set like on Day 20. If you closed that window, run these again in your `goal-tracker` folder:

```bash
C=$(grep '^OCI_COMPARTMENT_ID' local.properties | cut -d= -f2-)
TENANCY=$(grep '^tenancy' ~/.oci/config | cut -d= -f2-)
```

### A topic that emails you

A **topic** is a place OCI sends messages to. Whoever **subscribes** to it gets them: here, your email address.

```bash
TOPIC=$(oci ons topic create -c $C --name goal-tracker-alerts \
  --description "Emails when the goal tracker is down" \
  --query 'data."topic-id"' --raw-output)

oci ons subscription create -c $C --topic-id $TOPIC \
  --protocol EMAIL --subscription-endpoint you@example.com
```

Use your own email address. OCI sends it a confirmation email: open it and click **Confirm subscription**. Until you do, nothing is sent to you.

### Permission to send the signal

On Day 20, the server got permission to use Generative AI, and nothing else. Now it needs one more: to send our signal to OCI Monitoring.

```bash
oci iam policy create -c $TENANCY --name goal-tracker-metrics \
  --description "Let the goal-tracker server send its alive signal" \
  --statements "[\"Allow dynamic-group goal-tracker-servers to use metrics in compartment goal_tracker_2027 where target.metrics.namespace = 'goal_tracker'\"]"
```

The `where` part narrows it: the server can only send metrics named under `goal_tracker`, our own, and can't touch any others.

### The signal

The server sends the signal with the OCI CLI. **On the server**, install it with Oracle's install script:

```bash
curl -fsSL https://raw.githubusercontent.com/oracle/oci-cli/master/scripts/install/install.sh -o /tmp/oci-install.sh
bash /tmp/oci-install.sh --accept-all-defaults
```

It installs to `~/bin/oci`. There's no config file to set up: like Spring AI on Day 20, it signs in with the server's own identity.

Then a small script that checks the app and sends the signal. On the server:

```bash
nano ~/alive.sh
```

```bash
#!/bin/bash
# If the app is healthy, tell OCI Monitoring it's alive. cron runs this every 5 minutes.
set -e

# Stop here, sending nothing, if the app isn't UP.
curl -fsS -m 10 localhost:8080/actuator/health > /dev/null

COMPARTMENT=$(grep '^OCI_COMPARTMENT_ID=' ~/goal-tracker.env | cut -d= -f2-)
REGION=$(curl -fsS -m 5 -H "Authorization: Bearer Oracle" http://169.254.169.254/opc/v2/instance/canonicalRegionName)
NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)

~/bin/oci monitoring metric-data post --auth instance_principal \
  --endpoint "https://telemetry-ingestion.$REGION.oraclecloud.com" \
  --metric-data "[{\"namespace\":\"goal_tracker\",\"compartmentId\":\"$COMPARTMENT\",\"name\":\"alive\",\"dimensions\":{\"app\":\"goal-tracker\"},\"datapoints\":[{\"timestamp\":\"$NOW\",\"value\":1}]}]" \
  > /dev/null
```

- **`curl -fsS -m 10 localhost:8080/actuator/health`**: ask the app if it's healthy. `-f` makes curl fail if the answer isn't a success, which is what happens when health is `DOWN` (Actuator answers `503`). `-m 10` gives up after 10 seconds. With `set -e`, a failure stops the script there, so no signal is sent.
- **`COMPARTMENT`** comes from the env file you made on Day 20, and **`REGION`** from the server itself: every OCI server can ask `169.254.169.254` about itself.
- **`--auth instance_principal`**: sign in as the server, not with a key file.
- **`--metric-data`**: one number, `1`, called `alive`, in our own `goal_tracker` namespace.

Make it runnable, and run it once:

```bash
chmod +x ~/alive.sh
~/alive.sh
```

No output means it worked. Now run it every five minutes. Open the list of scheduled jobs:

```bash
crontab -e
```

(The first time, it asks which editor to use: pick `nano`.) Add this line at the end:

```
*/5 * * * * ~/alive.sh
```

**`*/5 * * * *`** means every 5 minutes. **cron** is Linux's built-in scheduler, and these five fields are minute, hour, day, month and weekday.

### The alarm

Back in your **laptop** terminal:

```bash
oci monitoring alarm create -c $C --display-name goal-tracker-down \
  --metric-compartment-id $C --namespace goal_tracker \
  --query-text 'alive[5m].absent()' \
  --severity CRITICAL --pending-duration PT10M \
  --body "The goal tracker hasn't said it's alive for 10 minutes. On the server: docker ps, then docker logs goal-tracker." \
  --destinations "[\"$TOPIC\"]" --is-enabled true
```

- **`alive[5m].absent()`**: true when no `alive` signal has arrived.
- **`--pending-duration PT10M`**: it has to stay that way for 10 minutes before the alarm fires, so one slow restart doesn't wake you up.
- **`--destinations`**: where the email goes: your topic.

### Test it

An alert you've never seen fire isn't one you can trust. On the server:

```bash
docker stop goal-tracker
```

Check the alarm's status from your laptop, every few minutes:

```bash
oci monitoring alarm-status list-alarms-status -c $C \
  --query "data[?\"display-name\"=='goal-tracker-down'].status" --raw-output
```

It says `OK` at first. About **20 minutes** later, it says `FIRING`, and an email arrives. That's up to 10 minutes for the missing signal to show (OCI looks at whole 5-minute blocks), plus the 10-minute wait. Start the app again:

```bash
docker start goal-tracker
```

About **10 minutes** later, after the next signal, it's `OK` again, and you get a second email saying so.

### And the bill

The AI costs money per call. Day 5's budget alert still watches your whole account, but now the AI runs every time you open a goal page. Open **Billing & Cost Management** → **Budgets** in the OCI Console and check the alert is still there, and set to email you. Our caching and limits from Day 17 keep the cost tiny, and the alert means you'd know if that ever changed.

## IF IT DOESN'T WORK

- **`/actuator/health` gives a 404:** Actuator isn't in the running version. Check the dependency is in `pom.xml`, then rebuild, or on the server, run `~/deploy.sh`.
- **`/actuator/health` says `DOWN`:** look for the component that says `DOWN` in the answer. If it's `db`, the app can't reach the database: the logs say why, usually the password or the wallet.
- **No new log lines:** check you're looking at the right container (`docker ps`), and that the version with the new lines is deployed.
- **`~/alive.sh` prints `NotAuthorizedOrNotFound`:** the `goal-tracker-metrics` policy is missing, or names a different group or compartment. New policies can take a minute or two to apply.
- **`~/alive.sh` prints `curl: (7) Failed to connect`:** the app isn't running. Check `docker ps`.
- **No emails at all:** check you clicked **Confirm subscription** in OCI's email. `oci ons subscription list -c $C --topic-id $TOPIC` should say `ACTIVE`, not `PENDING`.
- **The alarm fires, but the app works:** run `~/alive.sh` by hand on the server and read what it prints. If it's fine, check `crontab -l` still has the line.

## ✅ CHECKPOINT

- [ ] An `INFO` line for every plan and every nudge, with how long it took, and no notes in any log line
- [ ] `LOGGING_LEVEL_WEB=info` on the server, and the log size limits in `deploy.sh`
- [ ] `/actuator/health` answers `UP`, and `/actuator/env` answers 404
- [ ] 44 tests passing
- [ ] An OCI alarm that went `FIRING` when you stopped the app, and `OK` again when you started it
- [ ] Your OCI budget alert still on

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: what would change if a million people used this.
