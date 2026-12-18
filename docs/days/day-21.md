# Online with Tailscale

> **In one sentence:** today you open the app on your phone, from anywhere, over a private network called **Tailscale**: only your own devices can reach it, there's no login screen, and the server still has no web ports open.

This finishes two user stories from Day 2: 7, *"I want my goals to be private so that only I can see them"*, and 8, *"I want to use it from any device so that I can check in anywhere."*

## WHO GETS IN?

The app is running on your server, and nothing on the internet can reach it. Now it has to reach **you**, on your phone and laptop, and **nobody else**. Otherwise anyone who found it could read your notes, delete your goals, and run up your OCI bill: the nudge, search and "Plan my year" all call the AI.

The usual way is a login page: a users table, hashed passwords, "forgot my password", sessions. That's a lot of code to get right, and a mistake in any of it is a way in. For an app with one person in it, there's a simpler answer: don't put the app on the public internet at all.

**Tailscale** makes a private network out of your own devices, wherever they are. Your phone, your laptop and your server each run the Tailscale app, signed in to your account. They can reach each other, as if they were all on your home Wi-Fi. Nobody else can even see that the server exists.

```
your phone ──┐
             ├──▶ your private network (Tailscale) ──▶ your OCI server
your laptop ─┘                                        (no web ports open)
```

- **No login screen.** You sign in to Tailscale once per device. After that, the app just opens.
- **The server keeps its doors shut.** Like the calls to OCI's AI, Tailscale on the server connects **out**, so nothing has to be opened. The security list from yesterday doesn't change.
- **Everything is encrypted** between your devices and the server, even on café Wi-Fi.
- **Free** for personal use, with no domain to buy.

The trade-off: only devices in your Tailscale network can open the app. There's no link you can send to a friend. For a private goal tracker, that's what we want.

---

## WHAT WE'RE DOING TODAY

1. **A Tailscale account**
2. **Put the server on it**
3. **Put your phone and laptop on it**
4. **Give the app an `https://` address**
5. **Open it on your phone**, on mobile data

## 1. A TAILSCALE ACCOUNT

Go to [tailscale.com](https://tailscale.com) and click **Get started**. Sign in with Google, Microsoft, GitHub or Apple. There's no new password to make, and no card.

Tailscale asks what you're using it for: choose **personal use**. It then offers to help you add your first device. You can skip that, because we start with the server.

## 2. PUT THE SERVER ON IT

Connect to your server, like yesterday:

```bash
ssh -i ~/.ssh/goal-tracker.key ubuntu@<public-ip>
```

Install Tailscale with its official install script, then start it:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

`tailscale up` prints a link. Open it in your browser, on your laptop, and click **Connect**. That adds the server to your account. Back on the server, the command finishes.

Your server is now in your private network, with the name `goal-tracker`. Check it in the [Tailscale admin console](https://login.tailscale.com/admin/machines): it's in the **Machines** list.

**One setting, so it doesn't drop out in six months.** Every device's sign-in expires after 180 days by default, and then it has to be signed in again. That's sensible for a phone, but your server can't click a link. In the Machines list, click the **…** next to `goal-tracker` → **Disable key expiry**.

## 3. PUT YOUR PHONE AND LAPTOP ON IT

Install the **Tailscale** app on each device: from the App Store or Google Play on your phone, and from [tailscale.com/download](https://tailscale.com/download) on your laptop. Open it, sign in with the **same account** as step 1, and turn it on. Your phone asks to add a VPN configuration: allow it. That's how Tailscale's private network shows up on a phone.

Check: the Machines list now has your server, your phone and your laptop.

Now try it from your laptop, with Tailscale on:

```
http://goal-tracker:8080
```

It doesn't load. Tailscale reaches the server, but yesterday's `deploy.sh` connected port 8080 to `127.0.0.1` only: "this server only". We don't open that. Instead, Tailscale itself will pass the requests in.

## 4. GIVE THE APP AN HTTPS ADDRESS

On the server:

```bash
sudo tailscale serve --bg 8080
```

**`tailscale serve`** tells Tailscale: requests that arrive over your private network go to `localhost:8080` on this server. `--bg` keeps it running in the background, and it starts again when the server reboots.

The first time, it says **"Serve is not enabled on your tailnet"**, with a link, and waits. Open the link and click **Enable**: that turns on Tailscale's serve feature, and HTTPS addresses, for your whole network, once. Back on the server, press **Ctrl+C** and run the command again.

It prints your app's address, something like:

```
https://goal-tracker.tail1234.ts.net
```

That's a real HTTPS address, with a certificate, and it only works on your devices. Open it on your laptop: **your goals**.

**Why HTTPS, if Tailscale is encrypted already?** The connection is private either way. But browsers treat `http://` addresses as unsafe: they show warnings, and some features only work over `https://`. This way the browser is happy too.

## 5. OPEN IT ON YOUR PHONE

The test that matters: on your phone, **turn Wi-Fi off**, so you're on mobile data, away from your home network. Check Tailscale is on, and open your `https://goal-tracker....ts.net` address.

Your goals. Check in for this week. Open a goal and read your nudge. 🎉

Then the other half of the test: on any device **without** Tailscale (or with it switched off), open the same address. It doesn't load. To everyone else, the app doesn't exist.

**Make it feel like an app:** in Safari, tap **Share** → **Add to Home Screen** (on Android, in Chrome: **⋮** → **Add to Home screen**). It gets an icon next to your other apps.

## WHAT IF MORE PEOPLE WANTED TO USE IT?

You can share your server with a friend's Tailscale account, from the **…** menu in the Machines list. But they'd see **your** goals: `GoalRepository` hands every goal to whoever asks, because nothing in our code ever needed to know who's who.

Giving each person their own goals is app work: a login, and an owner on every goal. That's on Day 25's list of ways to make the app yours.

## IF IT DOESN'T WORK

- **The address doesn't load on your phone:** check Tailscale is turned on in the app, and that it's signed in to the same account as the server.
- **`tailscale serve` says "Serve is not enabled on your tailnet":** open the link it prints and click **Enable**, then press **Ctrl+C** and run the command again.
- **`502 Bad Gateway`:** Tailscale reached the server, but the app isn't answering on port 8080. On the server, check `docker ps` lists `goal-tracker`, and `curl localhost:8080/api/goals` answers. If not, `docker logs goal-tracker` shows why.
- **It worked, and months later the server is missing:** its key expired. Run `sudo tailscale up` on the server again, and check **Disable key expiry** is set.
- **The address works but the page looks broken:** wait for the first load to finish. The first visit after a deploy can take a few seconds while the app starts.

## ✅ CHECKPOINT

- [ ] Server, phone and laptop in your Tailscale network, and key expiry off for the server
- [ ] `https://goal-tracker....ts.net` opens on your phone, on mobile data
- [ ] It doesn't open on a device without Tailscale
- [ ] The server still has only port 22 open

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: every push to GitHub tests and deploys itself.
