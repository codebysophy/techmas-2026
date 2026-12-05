# Tour OCI Always Free

> **In one sentence:** "the cloud" is just someone else's computers you rent by the minute. Oracle Cloud (OCI) gives you a generous chunk of them **free**, and that's where our app will live.

## WHAT IS "THE CLOUD"?

When your app is "in the cloud," it runs on a server in a data center instead of on your laptop. That means:

- It stays on when your laptop is closed
- Anyone with the link can use it
- You don't have to buy or maintain hardware

## WHAT'S FREE

OCI has two kinds of free:

1. **Always Free**: resources that cost nothing as long as you stay within the limits
2. **Free trial credits**: extra credit for your first 30 days to try paid services

The Always Free pieces we'll use:

| Service | What we'll use it for |
|---|---|
| **Compute (Ampere A1 VM)** | The server that runs our Java app |
| **Autonomous Database** | Where our goals and check-ins live |
| **Object Storage** | Storing files |
| **Select AI** (comes with Autonomous DB) | Asking your data questions in plain English on Day 17 |

Check the [current Always Free list](https://www.oracle.com/cloud/free/) for exact limits. They change from time to time.

## ⚠️ THE HONEST PART

- **Signup asks for a credit card.** It's used to verify you're a real person.
- **The AI service (OCI Generative AI) is NOT part of Always Free.** It's pay-per-use. For an app like ours that's usually cents, but it's not zero.
- **Set a budget alert on day one** (steps below) so you're never surprised.

## SIGN UP: STEP BY STEP

1. Go to [oracle.com/cloud/free](https://www.oracle.com/cloud/free/) and click **Start for free**.
2. Fill in **Account Information**: your billing country (where your card's billing address is), your name and your email. Click **Verify my email**, then open the email from Oracle and click the link in it.
3. **Choose your home region carefully. You can't change it later.**
   Pick a region close to you that **also runs the AI models on demand**, because we use them in Week 3:
   - **US:** pick **US Midwest (Chicago)**. Ashburn and Phoenix only have some of the models we need.
   - **Europe:** **Germany Central (Frankfurt)**
   - **Asia:** **Japan Central (Osaka)**
   - **Somewhere else?** Check the [model availability by region](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm) table. You want a region with a ✓ for both **Cohere Command A** and **Cohere Embed**.
4. Finish verification and wait for the account to be ready (it can take a few minutes).

## SET A BUDGET ALERT (DO THIS TODAY)

1. In the OCI Console, open the menu → **Billing & Cost Management** → **Budgets**.
2. Click **Create Budget**. Set an amount like **$5/month**.
3. Add an alert rule to email you at 50%.

Now if anything ever starts costing money, you'll know.

## CONSOLE TOUR: WHERE THINGS ARE

- **☰ Menu (top left):** every service lives here
- **Region (top right):** make sure it's your home region
- **Compartments:** folders for your cloud stuff. Create one called `techmas` to keep everything together: ☰ Menu → **Identity & Security** → **Compartments** → **Create Compartment**. Name it `techmas`, give it any description, and leave the parent as your root compartment.

## ✅ CHECKPOINT

- [ ] OCI account created
- [ ] Home region chosen (with Generative AI support)
- [ ] Budget alert set
- [ ] A compartment called `techmas`

**That's Week 1!** You've planned an app, sketched the system, set up your machine and your cloud. Tomorrow, we write our first real code. 🎄
