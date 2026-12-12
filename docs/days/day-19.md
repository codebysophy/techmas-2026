# Docker

> **In one sentence:** **Docker** packs your app and everything it needs to run (Java included) into one **image**, so it runs the same on your laptop, on a server, or on anyone's computer.

## "WORKS ON MY MACHINE"

Tomorrow the app moves to a server in Oracle Cloud. That server is a fresh Linux machine. It doesn't have Java 27, your wallet, your `~/.oci` key, or your `local.properties`. You could install and copy everything by hand, but every step is a chance to get something slightly different from your laptop, and then the app breaks there and works here.

Docker fixes that by shipping the app **with** its Java, in one package that runs the same everywhere. The things that must never be inside the package (passwords, the wallet, keys) get handed to it when it starts.

Five words for today:

| Word | What it is |
|---|---|
| **Dockerfile** | The recipe: a text file that says how to build the package |
| **Image** | The package itself: your app, Java, and a small Linux, frozen |
| **Container** | A running copy of an image. Stop it, delete it, start a new one: the image doesn't change |
| **Volume** | A folder from your computer, plugged into the container while it runs |
| **Environment variable** | A name and a value handed to the app when the container starts |

---

## WHAT WE'RE BUILDING TODAY

1. **Before you pack: where the secrets are**, and how a container gets them
2. **Check your git history** for secrets
3. **Install Docker**
4. **A Dockerfile**, and a list of what stays out of the image
5. **Build the image**
6. **Run it**: first on its own, then with your database and AI plugged in

## 1. BEFORE YOU PACK: WHERE THE SECRETS ARE

The app has two secrets, and both live in one file, `local.properties`, next to `pom.xml`:

```
DB_PASSWORD=the local_dev password
OCI_COMPARTMENT_ID=ocid1.compartment.oc1..your-ocid
```

The settings files only have their **names**:

- `application-oracle.yaml` says `password: ${DB_PASSWORD}` (Day 9)
- `application-ai.yaml` says `compartment-id: ${OCI_COMPARTMENT_ID}` (Day 13)

Both start with `import: optional:file:local.properties`, which is how Spring finds the values. So the settings files have nothing secret in them and are in git, and `local.properties` is in `.gitignore`, so it never is.

**Does your `application-oracle.yaml` still have the password typed into it?** Day 9 used to work that way, with the whole file in `.gitignore`. If yours does, switch it over now, so it matches the rest of the series:

1. Add a line to `local.properties`: `DB_PASSWORD=` and your password, with no quotes.
2. In `application-oracle.yaml`, change the `password:` line to `password: ${DB_PASSWORD}`, and add the `import` under `spring:`, like Day 9 shows.
3. In `.gitignore`, remove the two lines for `application-oracle.yaml`. Make sure `local.properties` is still there.

Restart the app with `oracle,ai`. If your goals load, it worked. (The [repo]({{REPO}}) made this same change in one commit, "Keep the database password in local.properties, not in the Oracle profile".)

### What stays where it is

Two more things are credentials, and they're already outside the project:

- **The wallet**, in `~/wallets/goals`. In step 6 we plug that folder into the container.
- **Your OCI API key**, in `~/.oci`. Tomorrow the server gets its own way into OCI, with no key file at all.

### How a container gets the secrets

The image must never contain `local.properties`: anyone who has the image could read your password. So in step 4, we keep the file **out** of the image.

But then how does the app inside the container get `DB_PASSWORD`? With an **environment variable**: a name and a value that are handed to a program at the moment it starts. Spring looks for every `${...}` name in environment variables too, not only in `local.properties`.

**Docker itself runs on your laptop, outside the container.** So when you start the container, Docker can read `local.properties` from your project folder and hand each line to the app as an environment variable. The file stays on your laptop. Only the values go in, and only into the running app, never into the image.

So the app always reads `${DB_PASSWORD}`, and only where the value comes from changes:

| Where the app runs | Where `DB_PASSWORD` comes from |
|---|---|
| Your laptop, with `./mvnw spring-boot:run` | `local.properties`, read by the app itself (the `import:` line) |
| A container on your laptop (step 6) | `local.properties`, read by **Docker**, and handed to the app as an environment variable |
| A container on the server (tomorrow) | A file of secrets on the server, read by Docker the same way |

None of the settings files change between the three. The `optional:` in `import: optional:file:local.properties` is what makes the containers work: inside them there's no `local.properties`, and with `optional:`, the app starts anyway.

## 2. CHECK YOUR GIT HISTORY

`.gitignore` only stops **future** mistakes. What if a secret was committed before you ignored the file?

Git keeps every version of every file, forever. Deleting a password in a new commit doesn't help: the old commit still has it, and anyone who clones the repo gets every old commit too.

`git log -S` finds every commit that **added or removed** a piece of text. Search for each value in `local.properties`. This reads them from the file, so you never type them out, and it prints only their names:

**Mac and Linux:**

```bash
while IFS='=' read -r name value; do echo "$name:"; git log --all --oneline -S "$value"; done < local.properties
```

**Windows (PowerShell):**

```powershell
Get-Content local.properties | ForEach-Object { $name, $value = $_ -split '=', 2; "${name}:"; git log --all --oneline -S $value }
```

What you want to see is the names with nothing under them:

```
DB_PASSWORD:
OCI_COMPARTMENT_ID:
```

**Nothing under a name means that value was never committed.**

To see what an answer looks like, here's a search on our own repo for some text that's *not* secret: the placeholder `your database password`, from an old version of the README:

```bash
git log --all --oneline -S "your database password"
```

```
a3c39b2 Remove Oracle setup steps from README
c65d943 Add Oracle setup steps to README
```

Two commits: the one that added it, and the one that removed it. The text is gone from the README today, but `c65d943` still has it, and always will. If that had been a real password, the removal commit wouldn't have helped.

**If you do find a real secret:** change it. Make a new password for the database user (Day 9), or a new API key in the OCI Console (Day 13), and delete the old one. Once a secret has been pushed, assume someone has it. It's possible to rewrite a repo's history, but it's tricky, and copies may already exist, so changing the secret is the fix that actually works.

## 3. INSTALL DOCKER

Install **Docker Desktop** from [docker.com](https://www.docker.com/products/docker-desktop/) (Mac, Windows or Linux) and open it. It's free for personal use. On a Mac, pick the download for your chip: **Apple silicon** or **Intel** ( → **About This Mac** tells you which).

When the whale icon in your menu bar (or system tray) stops moving, Docker is running. Check from a terminal:

```bash
docker run hello-world
```

Docker downloads a tiny test image and runs it. You should see **Hello from Docker!** in the output.

## 4. THE DOCKERFILE

**New file:** `Dockerfile`, with no extension, in the `goal-tracker` folder, next to `pom.xml`:

```dockerfile
# Stage 1: build the jar, with the full JDK
FROM eclipse-temurin:27-jdk AS build
WORKDIR /app
COPY . .
RUN ./mvnw -q -DskipTests package

# Stage 2: run it, with only the Java runtime
FROM eclipse-temurin:27-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Line by line:

- **`FROM eclipse-temurin:27-jdk AS build`**: start from an image someone already made, with Linux and Java 27 inside. `eclipse-temurin` is a free Java build, and `jdk` means it has everything needed to compile. We name this stage `build`.
- **`WORKDIR /app`**: work in a folder called `/app` inside the image.
- **`COPY . .`**: copy the project folder into it.
- **`RUN ./mvnw -q -DskipTests package`**: build the jar, the same command you'd run on your laptop. It skips the tests to keep the build quick. They still run on your laptop, and on Day 22 they'll run on every push.
- **The second `FROM`** starts again from a smaller image, `27-jre`: Java to **run** a program, with no compiler. Everything from the first stage is thrown away, except what we copy across.
- **`COPY --from=build /app/target/*.jar app.jar`**: take only the finished jar from the `build` stage.
- **`EXPOSE 8080`**: a note saying the app listens on port 8080.
- **`ENTRYPOINT`**: the command that runs when a container starts: `java -jar app.jar`.

**Why two stages?** The final image only has Java and your jar: no source code, no Maven, no compiler. It's smaller, and there's less in it that could be attacked.

### What stays out: `.dockerignore`

`COPY . .` copies **everything** in the folder, including files Git ignores. Docker doesn't read `.gitignore`. It has its own list.

**New file:** `.dockerignore`, next to the `Dockerfile`:

```
# Secrets: never inside an image
local.properties
.env
*.pem
src/main/resources/Wallet_goals/

# Built or local files Docker doesn't need
target/
data/
.git/
.idea/
.vscode/
.DS_Store
```

**Why it matters:** anyone who gets your image can open it and read every file in it. Our final image only copies the jar across, so `local.properties` wouldn't end up in it today. But it would still be sitting in the build stage, and one small change to the `Dockerfile` (a `COPY . .` in the second stage, say) would put your password in the image. So secrets never go in at all.

## 5. BUILD IT

In the `goal-tracker` folder:

```bash
docker build -t goal-tracker .
```

- **`-t goal-tracker`** names the image.
- **`.`** means "the Dockerfile is in this folder".

The first build takes a few minutes: Docker downloads both Java images, then Maven downloads every library. Later builds are faster, because Docker remembers the downloaded images.

Check it's there:

```bash
docker images goal-tracker
```

## 6. RUN IT

### On its own, with H2

```bash
docker run --rm -p 8080:8080 goal-tracker
```

- **`--rm`** deletes the container when it stops. The image stays.
- **`-p 8080:8080`** connects port 8080 on your computer to port 8080 in the container. Without it, the app runs but nothing outside the container can reach it.

Open [localhost:8080](http://localhost:8080). The app works, but your goals aren't there: with no profile, it uses H2, and this H2 lives **inside** the container. It started empty, and it's deleted with the container. Press **Ctrl+C** to stop it.

### With your database and AI

Run it from the `goal-tracker` folder, because it reads `local.properties` from there.

**Mac and Linux:**

```bash
docker run --rm -p 8080:8080 \
  --env-file local.properties \
  -e SPRING_PROFILES_ACTIVE=oracle,ai \
  -v ~/wallets/goals:/root/wallets/goals:ro \
  -v ~/.oci:/root/.oci:ro \
  goal-tracker
```

**Windows (PowerShell):**

```powershell
docker run --rm -p 8080:8080 `
  --env-file local.properties `
  -e SPRING_PROFILES_ACTIVE=oracle,ai `
  -e SPRING_DATASOURCE_URL="jdbc:oracle:thin:@goals_low?TNS_ADMIN=/root/wallets/goals" `
  -v C:/wallets/goals:/root/wallets/goals:ro `
  -v ${HOME}/.oci:/root/.oci:ro `
  goal-tracker
```

What each line hands the app:

- **`--env-file local.properties`**: every line of `local.properties` becomes an environment variable. Its `NAME=value` lines are exactly the format Docker wants. Your password goes into the running app, never into the image.
- **`-e SPRING_PROFILES_ACTIVE=oracle,ai`**: one more environment variable. It's the same as `-Dspring-boot.run.profiles=oracle,ai`, in the form Spring reads from the environment.
- **`-v ~/wallets/goals:/root/wallets/goals:ro`**: a **volume**. It plugs your wallet folder into the container at `/root/wallets/goals`. Inside the container, your home folder is `/root`, so this is exactly where `${user.home}/wallets/goals` in `application-oracle.yaml` looks. `:ro` means read-only: the container can read the wallet but not change it.
- **`-v ~/.oci:/root/.oci:ro`**: the same for your OCI key, so the `ai` profile finds `~/.oci/config`.
- **On Windows only**, `SPRING_DATASOURCE_URL` replaces the database address. Day 9 had Windows users write `C:/wallets/goals` into it, which doesn't exist inside the container (it's Linux in there). An environment variable wins over the yaml, so this swaps in the Linux path for the container only.

Open [localhost:8080](http://localhost:8080): **your goals are back**, read from Oracle. Open one and check the nudge says *AI*. Same app, same data, but this time running from a package that would run the same on any computer with Docker.

### Check there are no secrets in the image

```bash
docker run --rm --entrypoint ls goal-tracker -a /app
```

`--entrypoint ls` runs `ls` instead of Java, to look inside. You should see only `app.jar`: no `local.properties`, no wallet, no source code.

### The free server is ARM, and that's fine

Tomorrow's free server has an **ARM** processor (Ampere), like Apple silicon Macs. An image built on an Intel or AMD computer won't run on it. We don't need to worry about that: tomorrow we build the image **on the server itself**, from your GitHub repo, so it's always built for the right processor.

## IF IT DOESN'T WORK

- **`command not found: docker`:** the terminal was open before you installed Docker, so it doesn't know where `docker` is yet. Open a new terminal window.
- **`Cannot connect to the Docker daemon`:** Docker Desktop isn't running. Open it, and wait for the whale icon to stop moving.
- **`/bin/sh^M: bad interpreter` during the build (Windows):** `mvnw` has Windows line endings, which Linux can't run. Spring Initializr's `.gitattributes` prevents this, so check it's there, with the line `/mvnw text eol=lf`. Then delete `mvnw` and run `git checkout mvnw` to get it back with the right endings.
- **`./mvnw: Permission denied` during the build:** `mvnw` lost its "can run" flag. Run `git update-index --chmod=+x mvnw`, commit, and build again.
- **`Bind for 0.0.0.0:8080 failed: port is already allocated`:** something else is using port 8080, probably the app you started with `./mvnw spring-boot:run`. Stop it, or use `-p 8081:8080` and open `localhost:8081`.
- **The app won't start: `ORA-01017: invalid credential or not authorized; logon denied`:** the app didn't get the right `DB_PASSWORD`. Run the command from the `goal-tracker` folder, so Docker finds `local.properties`, and check the line is spelled exactly `DB_PASSWORD=`, with no quotes. When the value is missing, Spring doesn't stop. It sends the text `${DB_PASSWORD}` itself as the password, and Oracle refuses it.
- **`ORA-12263 … tnsnames.ora`:** the wallet isn't where the app looks. Check the left side of the `-v` points at the folder that contains `tnsnames.ora`.
- **AI calls fail with `Can't load the default config` or a missing key file:** the `-v ~/.oci` line is missing, or `key_file=` in `~/.oci/config` is a full path from your computer, like `/Users/you/.oci/oci_api_key.pem` or `C:\Users\...`. Inside the container that path doesn't exist. Change it to `key_file=~/.oci/oci_api_key.pem` (with your file's name), which works in both places.
- **`git status` shows `local.properties`:** it's missing from `.gitignore`. Add it before you commit anything.

## ✅ CHECKPOINT

- [ ] Both secrets in `local.properties`, and `application-oracle.yaml` in git with `${DB_PASSWORD}` in it
- [ ] `git log -S` finds neither secret in your history
- [ ] A `Dockerfile` and a `.dockerignore`, committed
- [ ] `docker build` works
- [ ] The app runs in a container, with your goals from Oracle and nudges from the AI
- [ ] Only `app.jar` inside the image

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: the same container, on a free Oracle Cloud server.
