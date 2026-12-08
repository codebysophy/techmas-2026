# How LLMs work

> **In one sentence:** a large language model (**LLM**) does one thing, over and over: it guesses the next word. Chat, milestones and coaching are all built on that one trick.

## WHY LEARN THIS BEFORE WRITING CODE?

This week the app gets an AI coach. Once you know what's happening inside the model, you'll know why it sometimes makes things up, why the same question gets different answers, and how to write prompts that work.

No code today. Just the ideas, and one experiment in OCI's Playground.

## THE ONE TRICK: GUESS THE NEXT WORD

Give a model the start of a sentence and it works out how likely every possible next word is:

```
"I want to run a half ___"

   marathon   92%
   mile        3%
   hour        1%
   ...
```

It picks one, adds it to the end, and guesses again with the longer sentence. A whole answer is hundreds of guesses in a row.

It learned those percentages by reading an enormous amount of text. **It doesn't look anything up.** It writes whatever *sounds* most likely, and most of the time that's also true. When it isn't, you get an answer that sounds just as confident and is simply wrong. That's called a **hallucination**.

## FOUR WORDS YOU'LL SEE ALL WEEK

| Word | What it means | Where we use it |
|---|---|---|
| **Token** | A chunk of a word. "Marathon" might be 2 tokens. Models read, write and charge by the token | Day 13 |
| **Prompt** | Everything you send the model: your instructions plus the user's text | Day 14 |
| **Temperature** | How adventurous the guesses are. Low: it almost always picks the most likely word. High: it takes more chances | Day 14 |
| **Context window** | How much text the model can read at once. Anything outside it, it can't see | Day 16 |

A prompt usually has two parts:

- The **system prompt** is the rules: *"You're a goal coach. Keep it to two sentences."*
- The **user prompt** is the request: *"Break 'run a half marathon' into monthly steps."*

## THE MODEL HAS NO MEMORY

Every request starts from zero. The model doesn't remember your last question, your goal, or your streak. Text goes in, text comes out, and nothing is kept.

So how does a chat app remember what you said three messages ago? **The app keeps the conversation and sends all of it again, every time.** When you send your third message, the model actually receives this:

```
System:    You're a helpful running coach.
User:      I want to run a half marathon.
Assistant: Great goal! How much do you run now?
User:      About 5k twice a week.
Assistant: Nice base. We can build from there.
User:      So what should I do this month?     ← the only new part
```

It reads the whole thing from the top, then guesses what comes next. It "remembers" the half marathon only because it's right there in the text it was just given.

That explains a few things you've probably noticed:

- **Long chats cost more.** Every message re-sends the whole history, and you pay per token.
- **Very long chats forget the beginning.** Once the history is bigger than the context window, the app has to drop or summarize the oldest messages.
- **"Memory" features are the same trick.** When a chat app remembers you're vegetarian, it saved that fact in a database and quietly adds it to your next prompt. The model itself learned nothing.

So there *are* databases that remember things about you: stored chats, memory features, files. They just sit **next to** the model, not inside it. Something always has to fetch the right pieces and put them in the prompt.

That's exactly what our app will do. If the coach is going to know you're on a 3-week streak, our backend has to look it up and put it in the prompt, every time. That's Day 16.

### WHEN THE CONTEXT FILLS UP

Everything the model reads in one request (the rules, the whole conversation, any saved facts, your new message) is its **context**. The **context window** is the most it can read at once. It's big, often hundreds of pages of text, but a long enough chat still fills it.

When that happens, the app has two choices:

- **Drop the oldest messages.** The model never sees them again, so it can contradict something you said at the start.
- **Summarize them.** The app asks the model to boil the old part down to a short summary, then sends the summary in place of the full history.

```
Before:  [rules] [message 1] [message 2] ... [message 300] [new message]   ← too big

After:   [rules] [summary of messages 1–250] [messages 251–300] [new message]
```

A summary keeps the gist but loses the details. If you mentioned an exact number or file name early on, it only survives if the summary kept it. That's why a very long chat can suddenly "forget" something specific: it was summarized away.

## ONE MORE IDEA: MEANING AS NUMBERS

There's a second kind of model we'll use this week. An **embedding model** doesn't write anything. It turns a piece of text into a long list of numbers, called an **embedding**.

The useful part: texts that *mean* similar things get similar numbers, even when they share no words. "Felt burnt out" and "exhausted, skipped two runs" end up close together. "Ran my fastest 5k" ends up far away.

If you squash those numbers down to two and plot each sentence as a dot, they group by meaning:

<svg viewBox="0 0 640 380" role="img" aria-label="Scatter plot: the three tired sentences cluster together on the left, the two good-run sentences cluster together on the right, and 'Bought new running shoes' sits on its own at the bottom" style="width:100%;max-width:640px;height:auto;display:block;margin:1.5em auto;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">
<rect x="50" y="20" width="570" height="300" fill="#fbf7f2" stroke="#e7d6cf"/>
<g stroke="#e7d6cf" stroke-width="1"><line x1="164" y1="20" x2="164" y2="320"/><line x1="278" y1="20" x2="278" y2="320"/><line x1="392" y1="20" x2="392" y2="320"/><line x1="506" y1="20" x2="506" y2="320"/><line x1="50" y1="95" x2="620" y2="95"/><line x1="50" y1="170" x2="620" y2="170"/><line x1="50" y1="245" x2="620" y2="245"/></g>
<ellipse cx="188" cy="120" rx="134" ry="64" fill="#6e0e1e" fill-opacity="0.06" stroke="#6e0e1e" stroke-dasharray="5 4"/>
<text x="60" y="44" font-size="12" font-weight="700" fill="#6e0e1e" letter-spacing="1">TIRED WEEKS</text>
<ellipse cx="484" cy="110" rx="132" ry="54" fill="#c2577a" fill-opacity="0.08" stroke="#c2577a" stroke-dasharray="5 4"/>
<text x="608" y="44" text-anchor="end" font-size="12" font-weight="700" fill="#c2577a" letter-spacing="1">GOOD RUNS</text>
<g font-size="13" fill="#4a0a14">
<circle cx="96" cy="92" r="7" fill="#6e0e1e"/><text x="108" y="96">Felt burnt out this week</text>
<circle cx="118" cy="124" r="7" fill="#6e0e1e"/><text x="130" y="128">Exhausted, skipped two runs</text>
<circle cx="102" cy="152" r="7" fill="#6e0e1e"/><text x="114" y="156">Too tired to train</text>
<circle cx="404" cy="94" r="7" fill="#c2577a"/><text x="416" y="98">Ran my fastest 5k ever</text>
<circle cx="372" cy="126" r="7" fill="#c2577a"/><text x="384" y="130">New personal best on the long run</text>
<circle cx="350" cy="272" r="7" fill="#8a5a64"/><text x="362" y="276">Bought new running shoes</text>
</g>
<text x="335" y="345" font-size="12" fill="#8a5a64" text-anchor="middle">Each dot is one sentence. Closer together = more similar meaning.</text>
<text x="335" y="365" font-size="11" fill="#8a5a64" text-anchor="middle" font-style="italic">An illustration: real embeddings have hundreds of numbers, squashed down to two here.</text>
</svg>

Nobody tells the model which sentences go together. It works that out from what they mean. That's how the app will search check-ins by meaning on Day 15.

## TRY IT: THE CHAT PLAYGROUND

The **Playground** is a page in the OCI Console where you can talk to the models directly, without writing code.

1. Sign in to OCI. Check the region at the top right is your home region from Day 5.
2. Open the ☰ menu → **Analytics & AI** → under **AI Services**, **Generative AI**.
3. Click **Go to playground**, then **Chat**.
4. Set **Compartment** to `goal_tracker_2027`, and in the **Model** list pick `cohere.command-a-03-2025` (not the `vision` one, which is for images).
5. Type this and click **Submit**:

   ```
   Give my 2027 goal "run a half marathon" a fun one-line motto
   ```

6. Click **Clear chat** and submit the same prompt again. Do it once more. Three tries, probably three different mottos. The model isn't looking up one right answer, it's picking from likely words, and at the default **Temperature** of `1` it takes chances.
7. Click the ⚙️ gear (top right) to open the parameters and set **Temperature** to `0`. Clear the chat and submit three more times. Now you get the same motto (or very nearly) every time.

Which one is better depends on the job. For a motto or a pep talk, variety is nice. For milestones the app has to save, we want steady answers, so on Day 14 we'll turn the temperature down.

Before you leave, click **View code**. That's the same request written as a program. Tomorrow our Spring Boot app sends it.

**About cost:** the Playground isn't free, it's pay-per-use like the rest of Generative AI (Day 5's honest part). A few tries like these cost a fraction of a cent, and your budget alert is watching.

## INTERVIEW BONUS

**"What's a hallucination, and how would you reduce it?"** A hallucination is the model confidently saying something false, because it writes what sounds likely, not what it has checked. To reduce it: put the facts it needs in the prompt, ask for a fixed format, and check the answer in code before you use it. We do all three this week.

## ✅ CHECKPOINT

- [ ] You can explain "it guesses the next word" to a friend
- [ ] You ran the motto prompt in the Chat playground and got different mottos
- [ ] At temperature 0, the answers settled down
- [ ] You can explain why "felt burnt out" and "exhausted, skipped two runs" would get similar numbers

Tomorrow: the same request, sent from Java.
