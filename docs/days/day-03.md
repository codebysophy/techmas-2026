# Sketch the system

> **In one sentence:** almost every app is the same four boxes, **frontend, backend, database, and outside services**, passing messages to each other.

## THE FOUR BOXES

```
   ┌────────────┐        ┌────────────┐        ┌────────────┐
   │  FRONTEND  │ ─────► │  BACKEND   │ ─────► │  DATABASE  │
   │ (browser)  │ ◄───── │ (Java API) │ ◄───── │  (Oracle)  │
   └────────────┘        └─────┬──────┘        └────────────┘
                               │  ▲
                               ▼  │
                         ┌────────────┐
                         │     AI     │
                         │ (OCI GenAI)│
                         └────────────┘
```

| Box | What it does | Restaurant version |
|---|---|---|
| **Frontend** | What you see and click | The menu and the table |
| **Backend** | The logic and the rules | The kitchen |
| **Database** | Remembers everything | The pantry |
| **AI service** | An outside expert we call | A specialist chef you phone for one dish |

The frontend **never** talks to the database directly. It always goes through the backend. That's how the backend can check who you are and enforce the rules.

## FOLLOW ONE CLICK

What actually happens when you click **"Add goal: Run a half marathon"**:

1. **Frontend** sends a request to the backend: *"Save this goal."*
2. **Backend** checks that you're logged in and that the goal isn't empty.
3. **Backend** asks the **AI**: *"Break 'run a half marathon' into 12 monthly milestones."*
4. **AI** sends back the milestones.
5. **Backend** saves the goal + milestones in the **database**.
6. **Backend** responds to the frontend: *"Saved! Here it is."*
7. **Frontend** shows it on your screen.

All of that happens in about a second.

## WHERE EACH BOX LIVES

| Box | We'll build it with | Day |
|---|---|---|
| Backend | Java + Spring Boot | 6–11 |
| Database | Oracle Autonomous Database | 8–9 |
| AI | OCI Generative AI | 12–16 |
| Frontend | HTML pages with Thymeleaf (part of Spring Boot) | 18 |
| All of it, online | Oracle Cloud (OCI) | 21 |

## INTERVIEW BONUS

"Walk me through what happens when a user clicks a button" is a very common interview question. If you can explain the 7 steps above, you're already ahead.

## YOUR HOMEWORK

- [ ] Draw the four boxes for **your** app idea from yesterday (paper is fine).
- [ ] Trace one click through it, step by step.

Tomorrow: we install everything you need to start coding.
