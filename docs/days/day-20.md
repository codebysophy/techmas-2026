# Deploy to OCI

> **In one sentence:** today the app leaves your laptop: yesterday's container runs on a free **Ampere** server in Oracle Cloud, talking to your database and to OCI's AI, with no key file on the server. Nobody can reach it from the internet yet: tomorrow you open it from your phone.

## WHAT "DEPLOYED" MEANS

On Day 3 we drew four boxes: the frontend, the backend, the database and the AI. Since Day 18 the frontend is the pages the backend sends, so the backend and its pages run together in one container. The database and the AI have been in Oracle Cloud since Weeks 2 and 3. Today the container moves there too.

Your laptop can be off, and the app keeps running.

**What's free:** OCI's Always Free tier includes up to 4 Ampere processor cores and 24 GB of memory, for as long as you want. We use half of that.

---

## WHAT WE'RE DOING TODAY

1. **Your code on GitHub**, so the server can download it
2. **Create the server**
3. **Keep the door shut:** no web ports open to the internet
4. **Install Docker** on it
5. **Let the server use AI without a key file**
6. **Ship and run the container**

## 1. YOUR CODE ON GITHUB

The server builds the image from your code, so it needs a copy. The simplest way: it downloads your code from GitHub, the same way you'd clone any repo.

If your `goal-tracker` isn't on GitHub yet:

1. On [github.com](https://github.com), click **+** → **New repository**. Name it `goal-tracker`, choose **Public**, and leave every box unticked (no README, no `.gitignore`: you have them already).
2. GitHub shows the commands to "push an existing repository". In your `goal-tracker` folder, run them. They look like this, with your username:

```bash
git remote add origin https://github.com/<your-username>/goal-tracker.git
git push -u origin main
```

**Public is safe** because of yesterday: no secret is in any file or in the history, so there's nothing in the repo to steal. (A private repo works too, but then the server needs its own key to download it. That's GitHub's "deploy keys", and it's not covered here.)

Make sure yesterday's `Dockerfile` and `.dockerignore` are committed and pushed.

## 2. CREATE THE SERVER

We create the server with the **OCI CLI**, Oracle's command-line tool, not the Console. You type commands instead of clicking through pages. The commands are the same every time, and you can copy them straight from here.

### Install the OCI CLI

On a Mac:

```bash
brew install oci-cli
oci --version
```

On Windows or Linux, follow Oracle's [install guide](https://docs.oracle.com/iaas/Content/API/SDKDocs/cliinstall.htm). The commands on this page are written for a Mac or Linux terminal. On Windows, run them in **Git Bash**, which came with Git.

**No setup needed:** the CLI signs in with `~/.oci/config` and the API key you made on Day 13, the same ones Spring AI uses.

### Two values the commands need

In your `goal-tracker` folder, save your compartment and tenancy OCIDs in two shell variables. The first comes from `local.properties`, the second from `~/.oci/config`:

```bash
C=$(grep '^OCI_COMPARTMENT_ID' local.properties | cut -d= -f2-)
TENANCY=$(grep '^tenancy' ~/.oci/config | cut -d= -f2-)
echo $C
echo $TENANCY
```

You should see two OCIDs, one starting `ocid1.compartment.` and one starting `ocid1.tenancy.`. **Run every command on this page in this same terminal window**, so the variables are still there. If you close it, run these lines again.

### The network

The server needs a network to live in, with a way out to the internet. That's four pieces:

- A **VCN** (virtual cloud network): your own private network in OCI
- An **internet gateway**: the door between that network and the internet
- A **route**: "traffic for the internet goes through the gateway"
- A **subnet**: the part of the network the server plugs into, with public addresses

```bash
VCN=$(oci network vcn create -c $C --display-name goal-tracker-vcn \
  --cidr-blocks '["10.0.0.0/16"]' --dns-label goaltracker \
  --wait-for-state AVAILABLE --query data.id --raw-output)

IGW=$(oci network internet-gateway create -c $C --vcn-id $VCN \
  --display-name goal-tracker-igw --is-enabled true \
  --wait-for-state AVAILABLE --query data.id --raw-output)

RT=$(oci network vcn get --vcn-id $VCN --query 'data."default-route-table-id"' --raw-output)
oci network route-table update --rt-id $RT --force \
  --route-rules "[{\"destination\":\"0.0.0.0/0\",\"destinationType\":\"CIDR_BLOCK\",\"networkEntityId\":\"$IGW\"}]"

SL=$(oci network vcn get --vcn-id $VCN --query 'data."default-security-list-id"' --raw-output)
SUBNET=$(oci network subnet create -c $C --vcn-id $VCN --display-name goal-tracker-subnet \
  --cidr-block 10.0.0.0/24 --dns-label public \
  --route-table-id $RT --security-list-ids "[\"$SL\"]" \
  --wait-for-state AVAILABLE --query data.id --raw-output)
```

- **`--wait-for-state AVAILABLE`** waits until each piece is ready before going on.
- **`--query data.id --raw-output`** prints only the new piece's OCID, so `VCN=$(...)` saves it for the next command.
- **`10.0.0.0/16`** and **`10.0.0.0/24`** are the private address ranges inside your network. Any private range works; these are the usual ones.

### An SSH key

The SSH key is the only way into your server. Make one on your laptop:

```bash
mkdir -p ~/.ssh
ssh-keygen -t ed25519 -N '' -C goal-tracker -f ~/.ssh/goal-tracker.key
```

This makes two files: `~/.ssh/goal-tracker.key`, the private half, which never leaves your laptop, and `~/.ssh/goal-tracker.key.pub`, the public half, which goes on the server. Never put either in your project folder.

### The server

Find the newest Ubuntu image for Ampere (not "Minimal"), and your availability domains:

```bash
IMAGE=$(oci compute image list -c $C --operating-system "Canonical Ubuntu" \
  --shape VM.Standard.A1.Flex \
  --query 'data[?!contains("display-name", `Minimal`)] | sort_by(@, &"display-name") | [-1].id' \
  --raw-output)

oci iam availability-domain list --query 'data[].name'
```

An **availability domain** is one of the region's data centres. Copy the first name from the list (it looks like `abcd:US-CHICAGO-1-AD-1`) and create the server there:

```bash
AD="abcd:US-CHICAGO-1-AD-1"

INSTANCE=$(oci compute instance launch -c $C --availability-domain "$AD" \
  --display-name goal-tracker --hostname-label goal-tracker \
  --shape VM.Standard.A1.Flex --shape-config '{"ocpus":2,"memoryInGBs":12}' \
  --image-id $IMAGE --subnet-id $SUBNET --assign-public-ip true \
  --ssh-authorized-keys-file ~/.ssh/goal-tracker.key.pub \
  --wait-for-state RUNNING --query data.id --raw-output)
```

- **`VM.Standard.A1.Flex`** with **2 OCPUs** and **12 GB** is half of the Always Free Ampere allowance.
- **`--ssh-authorized-keys-file`** puts your public key on the server, so your private key opens it.

This takes a minute or two. If it says **"Out of host capacity"**, the free Ampere servers in that data centre are all taken right now: set `AD` to the next name in the list and run it again. See "If it doesn't work" below.

When it finishes, get the server's public IP address:

```bash
oci compute instance list-vnics --instance-id $INSTANCE --query 'data[0]."public-ip"' --raw-output
```

### Connect

```bash
ssh -i ~/.ssh/goal-tracker.key ubuntu@<public-ip>
```

The first time, SSH asks whether you trust the server: type `yes`.

Your prompt changes to `ubuntu@goal-tracker`. You're on the server. Everything in steps 4 to 6 runs here, unless it says "on your laptop". Keep your first terminal window open as well, for the OCI commands in step 5.

## 3. KEEP THE DOOR SHUT

A server with a public address gets knocked on by bots within minutes. So we keep exactly one door, and it needs your key:

- **Port 22 (SSH)** is open, so you can get in. It only accepts your key, never a password.
- **Port 8080 is not open.** The app will run on the server, but the internet can't reach it.

OCI has two layers of firewall, and both already work this way:

1. **The network's security list.** Every new network gets a default one. Check what it lets in, in your laptop terminal:

```bash
oci network security-list get --security-list-id $SL \
  --query 'data."ingress-security-rules"[].{from:source, protocol:protocol, port:"tcp-options"."destination-port-range".min}' \
  --output table
```

   The only TCP rule (protocol `6`) is for port **22**. The rules with protocol `1` are **ICMP**, the network's own error messages, which OCI adds to every new network. Don't add any others.

2. **The server's own firewall:** OCI's Ubuntu images come with rules that block everything except SSH.

Tomorrow you reach the app without opening any of these. The connection goes **out** from the server, so there's no door to knock on.

## 4. INSTALL DOCKER

On the server, install Docker with its official install script:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

- The first line downloads Docker's script and runs it. It works out it's on Ubuntu on ARM and installs the right version.
- The second line lets the `ubuntu` user run `docker` without typing `sudo` every time.
- `exit` logs you out, because that change only applies to new logins. Connect again with the same `ssh` command.

Check:

```bash
docker run hello-world
```

## 5. AI WITHOUT A KEY FILE

On your laptop, Spring AI signs in to OCI with your key file in `~/.oci`. You could copy it to the server, but then a copy of your personal key sits on a computer on the internet, and anyone who gets into that server can act as you.

OCI has a better way: an **instance principal**. The server itself gets an identity, and you give that identity permission to use Generative AI, and nothing else. No key file anywhere.

Two parts. Run both in your **laptop** terminal, where `$INSTANCE` and `$TENANCY` are still set:

**A dynamic group: "which servers".** Its matching rule picks out your server by its OCID:

```bash
oci iam dynamic-group create -c $TENANCY --name goal-tracker-servers \
  --description "The goal-tracker server" \
  --matching-rule "instance.id = '$INSTANCE'"
```

**A policy: "what they may do".** Policies about the whole account live in the root compartment, which is your tenancy:

```bash
oci iam policy create -c $TENANCY --name goal-tracker-ai \
  --description "Let the goal-tracker server use Generative AI" \
  --statements '["Allow dynamic-group goal-tracker-servers to use generative-ai-family in compartment goal_tracker_2027"]'
```

Read it out loud and it says exactly what it does: our server may **use** Generative AI, in our compartment. It can't create, delete or see anything else in your account.

Spring AI needs one setting to sign in this way instead of with a file. We'll pass it as an environment variable in the next step:

```
SPRING_AI_OCI_GENAI_AUTHENTICATIONTYPE=INSTANCE_PRINCIPAL
```

It's `authentication-type: FILE` from `application-ai.yaml`, written as an environment variable. Environment variables win over the yaml, so on the server Spring AI signs in with the server's identity. On your laptop, nothing changes.

## 6. SHIP AND RUN

### The wallet

The server needs the database wallet, like your laptop does. On the server, make a folder for it:

```bash
mkdir -p ~/wallets
```

Then, **on your laptop**, copy the wallet into it:

```bash
scp -i ~/.ssh/goal-tracker.key -r ~/wallets/goals ubuntu@<public-ip>:~/wallets/
```

`scp` is `cp` over SSH: it copies files to another computer, with the same key. `-r` copies a whole folder.

### The secrets

On your laptop, they're in `local.properties`. On the server, they go in a file of their own, **outside** the project folder. On the server:

```bash
nano ~/goal-tracker.env
```

Type these four lines, with your real values:

```
DB_PASSWORD=the local_dev password
OCI_COMPARTMENT_ID=ocid1.compartment.oc1..your-ocid
SPRING_PROFILES_ACTIVE=oracle,ai
SPRING_AI_OCI_GENAI_AUTHENTICATIONTYPE=INSTANCE_PRINCIPAL
```

Save with **Ctrl+O**, **Enter**, then **Ctrl+X**. Then make the file readable only by you:

```bash
chmod 600 ~/goal-tracker.env
```

### The code

```bash
git clone https://github.com/<your-username>/goal-tracker.git ~/goal-tracker
```

### A deploy script

You'll do "get the newest code, build it, swap the container" every time you change the app, and on Day 22 GitHub will do it for you. So it goes in a script. On the server:

```bash
nano ~/deploy.sh
```

```bash
#!/bin/bash
# Get the newest code, build the image, and replace the running container.
set -e

cd ~/goal-tracker
git pull
docker build -t goal-tracker .

docker rm -f goal-tracker 2>/dev/null || true
docker run -d --name goal-tracker --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  --env-file ~/goal-tracker.env \
  -v ~/wallets/goals:/root/wallets/goals:ro \
  goal-tracker
```

Save it, make it runnable, and run it:

```bash
chmod +x ~/deploy.sh
~/deploy.sh
```

The first build takes a few minutes. What's new since yesterday's `docker run`:

- **`set -e`** stops the script at the first command that fails. If the build fails, the old container keeps running.
- **`docker rm -f goal-tracker`** removes the old container, if there is one. `|| true` means "and don't stop if there wasn't one".
- **`-d`** runs it in the background, so it keeps going after you log out.
- **`--restart unless-stopped`** starts it again if it crashes, or when the server reboots.
- **`-p 127.0.0.1:8080:8080`** connects port 8080 for **this server only** (`127.0.0.1` means "this computer"). Even if a firewall rule were ever opened by mistake, nothing outside could reach the app.
- **`--env-file ~/goal-tracker.env`**: the secrets, like yesterday's `local.properties`.
- **No `~/.oci` volume.** The server signs in to OCI with its own identity.

### Check it

Give it 30 seconds to start, then, still on the server:

```bash
curl localhost:8080/api/goals
```

Your goals, from Oracle, answered by the server. Then the AI, signed in with no key file:

```bash
curl "localhost:8080/api/ai/ask?q=Say%20hi%20in%20three%20words"
```

To see what the app is printing, like the startup lines you're used to:

```bash
docker logs -f goal-tracker
```

**Ctrl+C** stops watching. The app keeps running.

Now try the address from **your laptop**: `http://<public-ip>:8080`. It doesn't load, and that's the point. The app is running, and the internet can't reach it. Tomorrow you'll open it from your phone, without opening any of these doors.

## IF IT DOESN'T WORK

- **"Out of host capacity":** free Ampere servers are popular, and a region can run out for a while. Set `AD` to another availability domain from the list and run the `launch` command again. You can also try `"ocpus":1,"memoryInGBs":6`, or try again later. Some people find that upgrading the account to **Pay As You Go** helps. Always Free resources stay free on it, but set up a budget alert first (Day 5).
- **"Too many requests for the tenant":** you ran the `launch` command many times in a row. Wait a minute and try again.
- **`echo $C` prints nothing:** you're not in your `goal-tracker` folder, or `local.properties` has no `OCI_COMPARTMENT_ID` line (Day 13).
- **A wall of `SyntaxWarning` lines from the OCI CLI:** that's the CLI's Python being noisy. It's harmless, and the command still works.
- **`Permission denied (publickey)` when connecting:** use the user `ubuntu`, not `opc` (that's for Oracle Linux images), and check the `-i` path points at `~/.ssh/goal-tracker.key`.
- **`WARNING: UNPROTECTED PRIVATE KEY FILE!`:** run `chmod 600` on the key.
- **`permission denied while trying to connect to the Docker daemon socket`:** log out and back in after the `usermod` line.
- **The app won't start: `ORA-01017`:** check `DB_PASSWORD` in `~/goal-tracker.env`, with no quotes and no spaces around `=`.
- **`ORA-12263 … tnsnames.ora`:** the wallet isn't at `~/wallets/goals` on the server. `ls ~/wallets/goals` should list `tnsnames.ora`.
- **AI calls fail with `401` or `NotAuthorizedOrNotFound`:** the dynamic group's rule doesn't match the server (check `echo $INSTANCE` printed an OCID when you made the group), or the policy names a different group or compartment. New policies can take a minute or two to apply.
- **The app won't start on your laptop, with `Instance principals authentication can only be used on OCI compute instances`:** `INSTANCE_PRINCIPAL` got into your laptop's settings. It belongs only in the server's `goal-tracker.env`.
- **The build is very slow or gets killed:** check the shape has at least 6 GB of memory. Maven and Java need room to build.

## ✅ CHECKPOINT

- [ ] Your code on GitHub, with the `Dockerfile`
- [ ] An Always Free Ampere server, reachable only by SSH with your key
- [ ] A dynamic group and a policy that let it use Generative AI, and no key file on the server
- [ ] `~/deploy.sh` builds and runs the container
- [ ] `curl localhost:8080/api/goals` on the server lists your goals from Oracle, and `/api/ai/ask` answers
- [ ] `http://<public-ip>:8080` does **not** load from your laptop

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: you open it on your phone, from anywhere, and only you can.
