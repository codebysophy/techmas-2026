# CI/CD

> **In one sentence:** **CI/CD** means GitHub runs your tests on every push (**continuous integration**) and, when they pass, puts the new version live on your server (**continuous deployment**), so shipping a change is one `git push`.

## WHY

Right now, putting a change live means: run the tests on your laptop, push, connect to the server, run `~/deploy.sh`. Four steps, every time. Sooner or later you'll skip one, probably the tests, on the day it matters.

On Day 11 we wrote tests so that a mistake shows up before it reaches you. They only do that if they **always** run. So today GitHub runs them for you, on every push, and only a version that passes gets deployed:

```
git push ──▶ GitHub runs ./mvnw test
               ├─ ❌ a test fails → stop. The live app doesn't change, and GitHub emails you.
               └─ ✅ all pass (on main) → connect to your server → ~/deploy.sh
```

Your goals and check-ins aren't touched by any of this. They live in the database, not in the container, so a deploy only swaps the code.

---

## WHAT WE'RE BUILDING TODAY

1. **CI:** a GitHub Actions workflow that runs the tests on every push and pull request
2. **A deploy key** that can only do one thing: run `~/deploy.sh`
3. **Secrets for GitHub**, stored in the repo's settings, never in the code
4. **CD:** a deploy job that runs when the tests pass on `main`

## 1. CI: TESTS ON EVERY PUSH

**GitHub Actions** runs commands for you on GitHub's computers, when something happens in your repo. The instructions are a YAML file in a folder GitHub looks for: `.github/workflows/`.

**New file:** `.github/workflows/ci.yml`:

```yaml
name: CI/CD

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - uses: actions/setup-java@v6
        with:
          distribution: temurin
          java-version: 27
          cache: maven

      - name: Run the tests
        run: ./mvnw -B test
```

Reading it from the top:

- **`on:`** when to run: on every push to `main`, and on every pull request.
- **`jobs:`** a workflow is made of jobs. This one has one job, `test`. In step 4 we add a second.
- **`runs-on: ubuntu-latest`**: GitHub starts a fresh Linux computer for the job, and throws it away afterwards. Nothing from your laptop is on it.
- **`actions/checkout`** downloads your repo onto it.
- **`actions/setup-java`** installs Java 27, the same Temurin build as our Docker image. `cache: maven` keeps the downloaded libraries between runs, so later runs are faster.
- **`./mvnw -B test`**: the same command you run. `-B` ("batch mode") makes Maven's output plainer, for a log nobody types into.

The tests need no secrets. They use the in-memory H2 database and switch the AI off, the way we set them up on Day 13, so they run the same on GitHub as on your laptop.

Commit it and push:

```bash
git add .github/workflows/ci.yml
git commit -m "Run the tests on every push"
git push
```

On GitHub, open your repo's **Actions** tab. A run called **CI/CD** appears. Click it to watch the steps. After a couple of minutes: a green ✅. Go back to your repo's main page, and the ✅ is next to your last commit too.

### See it catch a mistake

Make a branch with a broken test, and open a pull request:

```bash
git switch -c break-a-test
```

In `StreakCalculatorTest`, change one expected number, for example a `3` to a `4`. Then:

```bash
git commit -am "Break a test on purpose"
git push -u origin break-a-test
```

GitHub prints a link to open a pull request. Open it, and create the pull request. The check runs, and fails with a red ❌, and the log shows which test and why. This is what a reviewer would see before deciding whether to merge.

Close the pull request without merging, and delete the branch:

```bash
git switch main
git branch -D break-a-test
git push origin --delete break-a-test
```

## 2. A DEPLOY KEY THAT CAN ONLY DEPLOY

To deploy, GitHub has to connect to your server, like you do with `ssh`. So it needs a key. We won't give it yours: yours can do anything on the server. We make a new key, just for GitHub, and tell the server that this key may run `~/deploy.sh` and nothing else.

**On your laptop**, make the key pair:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/goal-tracker-deploy -N "" -C github-deploy
```

That makes two files:

- `~/.ssh/goal-tracker-deploy`: the **private** key. It goes to GitHub in step 3, and nowhere else.
- `~/.ssh/goal-tracker-deploy.pub`: the **public** key. It goes on the server.

Print the public key, and copy the whole line it shows (it starts with `ssh-ed25519`):

```bash
cat ~/.ssh/goal-tracker-deploy.pub
```

**On the server**, open the list of keys it accepts:

```bash
nano ~/.ssh/authorized_keys
```

There's already one line: your own key. **Don't change it.** Add a new line at the end: type `command="/home/ubuntu/deploy.sh",restrict ` (with the space at the end), then paste the public key straight after it. The new line looks like this:

```
command="/home/ubuntu/deploy.sh",restrict ssh-ed25519 AAAAC3Nz...the rest... github-deploy
```

- **`command="/home/ubuntu/deploy.sh"`**: whatever someone with this key asks for, the server runs `deploy.sh` instead.
- **`restrict`**: and nothing else. No shell, no copying files, no tunnels.

So even if this key ever leaked, the worst anyone could do with it is deploy your own code from your own repo.

Test it **from your laptop**:

```bash
ssh -i ~/.ssh/goal-tracker-deploy ubuntu@<public-ip>
```

You don't get a prompt. Instead, the server runs a deploy, prints the build, and disconnects. That's exactly what GitHub will do.

## 3. SECRETS FOR GITHUB

GitHub needs two things to connect: the private key and the server's address. Neither goes in the repo. Instead they go in the repo's **secrets**: settings that workflows can read, that GitHub never shows again after you save them, and that it hides if they'd appear in a log.

On GitHub: your repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Add two:

| Name | Value |
|---|---|
| `SERVER_HOST` | your server's public IP address |
| `SERVER_SSH_KEY` | the **private** key: the whole output of `cat ~/.ssh/goal-tracker-deploy`, including the `-----BEGIN` and `-----END` lines |

## 4. CD: DEPLOY WHEN THE TESTS PASS

Add a second job at the end of `ci.yml`, under `jobs:`, at the same indentation as `test:`:

```yaml
  deploy:
    needs: test
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to the server
        env:
          SSH_KEY: ${{ secrets.SERVER_SSH_KEY }}
          HOST: ${{ secrets.SERVER_HOST }}
        run: |
          mkdir -p ~/.ssh
          echo "$SSH_KEY" > ~/.ssh/deploy_key
          chmod 600 ~/.ssh/deploy_key
          ssh -i ~/.ssh/deploy_key -o StrictHostKeyChecking=accept-new ubuntu@"$HOST"
```

- **`needs: test`**: this job only starts once `test` has passed. If a test fails, it never runs.
- **`if:`**: and only for a push to `main`. A pull request runs the tests, but never deploys.
- **`${{ secrets.SERVER_SSH_KEY }}`**: reads the secret you saved in step 3.
- **The `run:` lines** save the key to a file, like yours in `~/.ssh`, and connect. There's no command after the address, because the server decides what runs: `deploy.sh`.
- **`StrictHostKeyChecking=accept-new`** answers "yes" to "do you trust this server?", the question SSH asked you on Day 20, because nobody is there to type it.

Your whole `ci.yml` now has two jobs, `test` and `deploy`. Commit it on its own, so your history says what changed:

```bash
git commit -am "Deploy when the tests pass"
```

Don't push yet: the next change gives the deploy something you can see.

### Try it

Change something you'll see: in `goals.html`, change `<h1>My 2027 goals</h1>` to `<h1>My 2027 goals ✨</h1>`. Run the tests on your laptop, then commit and push:

```bash
git commit -am "Add a sparkle to the home page"
git push
```

Watch the **Actions** tab: `test`, then `deploy`. When both are green, open your app on your phone. ✨ is there. You never touched the server.

From now on, this is how you change the app: change, push, and it's live in a few minutes if the tests pass.

## IF IT DOESN'T WORK

- **The `test` job fails, but `./mvnw test` passes on your laptop:** read the log for the failing test. A common cause is a test that depends on your laptop: a file in `data/`, your `local.properties`, or your time zone.
- **`./mvnw: Permission denied`:** `mvnw` lost its "can run" flag. Run `git update-index --chmod=+x mvnw`, then commit and push.
- **`deploy` fails with `Permission denied (publickey)`:** the public key isn't in the server's `authorized_keys`, or `SERVER_SSH_KEY` is missing a line. Paste the whole private key again, including the `BEGIN` and `END` lines.
- **`deploy` fails with `Connection timed out`:** check `SERVER_HOST` is the public IP, and port 22 is still open in the security list.
- **`deploy` connects and the build fails:** the log shows the server's build output. Connect with your own key and run `~/deploy.sh` to see the same thing. The running app keeps going, because `set -e` stops the script before it removes the old container.
- **You locked yourself out of the server:** if you changed your own key's line in `authorized_keys`, use **Console connection** on the instance's page in the OCI Console to get in and fix it.

## ✅ CHECKPOINT

- [ ] Every push shows a ✅ or ❌ on GitHub
- [ ] A pull request with a failing test shows ❌, and doesn't deploy
- [ ] A deploy key that can only run `deploy.sh`, and two secrets in the repo's settings
- [ ] Change a word on the home page, push, and see it live without touching the server

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: knowing when something breaks, before you find out the hard way.
