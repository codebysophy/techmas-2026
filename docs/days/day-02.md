# Write a good spec (for devs, and now for AI)

> **In one sentence:** most bugs get written before anyone writes code, because nobody wrote down what "done" looks like. A **spec** fixes that.

## WHY THIS MATTERS

When a feature comes out wrong, it's usually not the code. It's that "right" was never written down. A developer with a vague spec comes back with questions. **An AI with a vague spec doesn't ask. It guesses**, confidently, and fills every gap with something you didn't want.

Being able to describe exactly what you want is a skill now, not a chore.

## STEP 1: START WITH A USER STORY (THE WHAT + WHY)

A **user story** is one sentence that says who wants what, and why:

> **As a** [type of user], **I want** [to do something], **so that** [I get some benefit].

That's the *requirement*. It's the top line of every spec. The "so that" is the part people skip, and it's the one that tells you whether the feature actually worked.

Here are the stories for our goal tracker. Everything we build this month maps back to one of them:

| # | User story | Built on |
|---|---|---|
| 1 | As a user, I want to **add a goal** so that I can stop keeping it in my head | Day 7–9 |
| 2 | As a user, I want **AI to break my goal into milestones** so that it feels less overwhelming | Day 13–14 |
| 3 | As a user, I want to **check in weekly** so that I stay accountable | Day 8–9 |
| 4 | As a user, I want to **see my streak and progress** so that I stay motivated | Day 10 |
| 5 | As a user, I want **a weekly nudge from an AI coach** so that I know what to do next | Day 14–16 |
| 6 | As a user, I want to **search my past check-ins** so that I can spot patterns | Day 15 |
| 7 | As a user, I want **my goals to be private** so that only I can see them | Days 19 and 21 |
| 8 | As a user, I want to **use it from any device** so that I can check in anywhere | Day 18–21 |

**MVP (Minimum Viable Product)** = the smallest version that's still useful. For us that's stories **1, 3 and 4**. Spec those first.

## STEP 2: TURN THE STORY INTO A SPEC (EXACTLY WHAT DONE LOOKS LIKE)

A story says *what*. A spec says *exactly what*, so anyone can tell when it's done. A good spec has five parts:

1. **Why:** the "so that" from your story.
2. **Done when:** checks you can tick off. If you can't test it, rewrite it.
3. **Edge cases:** the weird inputs. Empty, too long, in the past, duplicated.
4. **Not in this:** what you're deliberately *not* building. This is what stops scope creep (and stops AI from "helpfully" adding stuff).
5. **Open questions:** what you don't know yet. Write them down instead of guessing.

## STEP 3: ADD FOUR LINES FOR AI

If an AI is going to build it, add:

- 🧱 **Context:** your stack and limits. *"Java + Spring Boot, don't add new libraries."*
- 📥 **Example:** one real input and exactly what you expect back.
- 🧪 **How to check:** *"Done means these tests pass."*
- ❓ **The line that saves you hours:** *"If anything's unclear, ask me before you build."*

## 🎁 THE SPEC TEMPLATE

Copy this. Fill in the brackets. Delete anything that doesn't apply, but never delete **Not in this**.

```
FEATURE: [short name]
STORY:   As a [type of user], I want [to do something]
         so that [I get some benefit]

DONE WHEN:
 ✅ [a check you can tick off]
 ✅ [a check you can tick off]
 ✅ [a check you can tick off]

EDGE CASES:
 - [weird input] → [what should happen]
 - [weird input] → [what should happen]

NOT IN THIS:
 - [thing you're not building yet]

OPEN QUESTIONS:
 - [what you don't know yet]

+ FOR AI:
 🧱 context:  [language, framework, what not to touch or add]
 📥 example:  [one real input] → [exactly what you expect back]
 🧪 check:    done = [tests pass / what you'll look at]
 ❓ If anything is unclear, ask me before you build.
```

## YOUR HOMEWORK

- [ ] Pick one user story (one of ours above, or one for your own app idea).
- [ ] Write a spec for it with the template: **3 checks, 1 edge case, 1 thing that's out.**
- [ ] Hand it to an AI. Then hand it *just the story* in a fresh chat. Compare what you get.

Tomorrow we take these specs and sketch the actual system: what talks to what.
