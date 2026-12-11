# Web pages with Thymeleaf

> **In one sentence:** today the app gets real pages you can click, on your laptop or your phone, with **Thymeleaf**: HTML templates that Spring Boot fills in with your data.

This starts user story 8 from Day 2: *"I want to use it from any device so that I can check in anywhere."*

## THE FRONTEND BOX

On Day 3 we sketched four boxes: the frontend, the backend, the database and the AI. We've built three of them. Until now, the only way into the app was `curl`. Today we build the **frontend**: the part a person sees.

There are two common ways to build one:

- **In the browser:** a separate JavaScript app (React, for example) that calls our JSON API.
- **On the server:** the server builds the finished HTML page and sends it to the browser.

We do it **on the server**, with **Thymeleaf**, to keep things simple.

Thymeleaf doesn't make the pages for you. **You still write every page yourself, in HTML**, plus a little CSS to style it. Each page is a **template**: ordinary HTML with a few blanks marked in it, like `th:text="${goal.title}"`. On every request, Thymeleaf fills in the blanks with real data and sends the finished page to the browser.

Any frontend needs HTML and CSS, because that's what browsers understand. With Thymeleaf it's HTML and CSS, a few `th:` attributes, and the same Java and Spring we've used all month.

Many teams split it instead: a separate frontend app, often in React, that calls a JSON API. That suits big, very interactive apps, or a web app and a phone app sharing one backend. We already have that JSON API, so a separate frontend could be added later without changing the backend.

Our controllers so far were `@RestController`s, which answer with JSON. Pages need a different kind:

| | Answers with | For |
|---|---|---|
| `@RestController` | JSON | curl and other programs |
| `@Controller` | an HTML page | people, in a browser |

We keep both. The API stays exactly as it is, and the pages sit next to it.

---

## WHAT WE'RE BUILDING TODAY

1. **Add Thymeleaf**
2. **A page controller** for every page and form
3. **The home page:** your goals, and a form to add one
4. **The goal page:** streak, nudge, check-in form, milestones, check-ins, and a loading animation while the year is planned
5. **An error page**
6. **A little CSS**, so it works on a phone
7. **Tests** for the pages

## 1. ADD THYMELEAF

In `pom.xml`, after the validation dependency:

```xml
		<!-- Web pages: HTML templates filled in on the server -->
		<dependency>
			<groupId>org.springframework.boot</groupId>
			<artifactId>spring-boot-starter-thymeleaf</artifactId>
		</dependency>
```

Thymeleaf looks for pages in two folders. Spring Initializr made both when you created the project, empty. If they aren't there (an empty folder isn't saved in git, so a fresh clone won't have them), create them:

| Folder | What goes in it |
|---|---|
| `src/main/resources/templates` | the HTML templates, with blanks for Thymeleaf to fill in |
| `src/main/resources/static` | files sent as they are, like our stylesheet |

## 2. THE PAGE CONTROLLER

Every page and every form gets one method. Create a **new file**, `src/main/java/com/techmas/goal_tracker/web/PageController.java`:

```java
package com.techmas.goal_tracker.web;

import com.techmas.goal_tracker.checkin.CheckInController;
import com.techmas.goal_tracker.checkin.NewCheckIn;
import com.techmas.goal_tracker.coach.NudgeController;
import com.techmas.goal_tracker.goal.Goal;
import com.techmas.goal_tracker.goal.GoalController;
import com.techmas.goal_tracker.goal.NewGoal;
import com.techmas.goal_tracker.milestone.MilestoneController;
import com.techmas.goal_tracker.progress.Progress;
import com.techmas.goal_tracker.progress.ProgressController;
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.time.Month;
import java.time.format.TextStyle;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

// The web pages.
//   GET  /                       → your goals, and a form to add one
//   POST /goals                  → add a goal
//   GET  /goals/{id}             → one goal: streak, nudge, check-in form, milestones, check-ins
//   POST /goals/{id}/check-ins   → check in for this week
//   POST /goals/{id}/milestones  → plan the year with AI

// @Controller, not @RestController: each method returns the NAME of a template,
// like "goals", and Thymeleaf turns src/main/resources/templates/goals.html into the page.
@Controller
public class PageController {

    // The pages use the API's controllers as plain Java objects, not over HTTP.
    // Same rules, same checks, same 404s: the logic lives in one place.
    private final GoalController goals;
    private final ProgressController progress;
    private final NudgeController nudges;
    private final MilestoneController milestones;
    private final CheckInController checkIns;

    public PageController(GoalController goals, ProgressController progress, NudgeController nudges,
                          MilestoneController milestones, CheckInController checkIns) {
        this.goals = goals;
        this.progress = progress;
        this.nudges = nudges;
        this.milestones = milestones;
        this.checkIns = checkIns;
    }

    // One line on the home page: a goal and how it's going.
    record GoalRow(Goal goal, Progress progress) {}

    // "Jan", "Feb", ... "Dec", for the milestones list.
    private static final List<String> MONTHS = Arrays.stream(Month.values())
            .map(m -> m.getDisplayName(TextStyle.SHORT, Locale.ENGLISH))
            .toList();

    // GET / → the home page.
    // The Model is a Map of everything the template can use, by name.
    @GetMapping("/")
    public String home(Model model) {
        model.addAttribute("rows", rows());
        model.addAttribute("newGoal", new NewGoal("", ""));    // the empty form
        return "goals";
    }

    // POST /goals → add a goal from the form.
    // @Valid checks it with NewGoal's rules, like the API does.
    // BindingResult holds what went wrong, instead of answering 400.
    @PostMapping("/goals")
    public String addGoal(@Valid @ModelAttribute("newGoal") NewGoal newGoal, BindingResult result, Model model) {
        if (result.hasErrors()) {
            // Show the same page again, with the errors and what they typed.
            model.addAttribute("rows", rows());
            return "goals";
        }
        goals.create(newGoal);
        // Post/Redirect/Get: send the browser to GET /, so a refresh can't add the goal twice.
        return "redirect:/";
    }

    // GET /goals/1 → one goal's page. 404 if there's no such goal.
    @GetMapping("/goals/{id}")
    public String goal(@PathVariable Long id, Model model) {
        model.addAttribute("goal", goals.get(id));
        model.addAttribute("progress", progress.progress(id));
        model.addAttribute("nudge", nudges.nudge(id));
        model.addAttribute("milestones", milestones.list(id));
        model.addAttribute("months", MONTHS);
        model.addAttribute("checkIns", checkIns.list(id));
        return "goal";
    }

    // POST /goals/1/check-ins → check in from the form, then back to the goal's page.
    @PostMapping("/goals/{id}/check-ins")
    public String checkIn(@PathVariable Long id, @Valid NewCheckIn form, BindingResult result,
                          RedirectAttributes flash) {
        if (result.hasErrors()) {
            flash.addFlashAttribute("error", result.getFieldErrors().getFirst().getDefaultMessage());
            return "redirect:/goals/" + id;
        }
        // An empty note box sends "", which we store as no note at all.
        String note = form.note() == null || form.note().isBlank() ? null : form.note().strip();
        try {
            checkIns.create(id, new NewCheckIn(form.onTrack(), note, form.date()));
            flash.addFlashAttribute("message", "Checked in. See you next week!");
        } catch (ResponseStatusException e) {
            flash.addFlashAttribute("error", e.getReason());       // e.g. already checked in this week
        }
        return "redirect:/goals/" + id;
    }

    // POST /goals/1/milestones → plan the year, then back to the goal's page.
    @PostMapping("/goals/{id}/milestones")
    public String planYear(@PathVariable Long id, RedirectAttributes flash) {
        try {
            milestones.create(id);
        } catch (ResponseStatusException e) {
            flash.addFlashAttribute("error", e.getReason());       // e.g. AI is switched off
        }
        return "redirect:/goals/" + id;
    }

    // Every goal, with its progress.
    private List<GoalRow> rows() {
        return goals.list().stream()
                .map(g -> new GoalRow(g, progress.progress(g.getId())))
                .toList();
    }
}
```

A few things are new here.

**`PageController` calls the other existing controllers.** It doesn't use the repositories. In its constructor it gets the controllers we already have, like `GoalController` and `CheckInController`, and calls their methods like any Java method: `goals.get(id)`, `checkIns.create(...)`, `milestones.create(id)`. No request goes over HTTP: a controller is just a Java class. So every rule lives in one place. Checking in twice in one week is refused by `CheckInController` whether you use `curl` or the web page, and a missing goal is the same `404` either way.

**The Model.** A page method gets a `Model`: a map of everything the template can use, by name. `model.addAttribute("goal", ...)` means the template can say `${goal.title}`. Then the method returns the template's name: `"goal"` means `templates/goal.html`.

**Forms with errors.** In the API, `@Valid` failing meant a `400`. A page can't show a person a `400`, so `addGoal` asks for a `BindingResult` right after the form. Spring puts the broken rules in it instead of stopping, and we show the same page again, with the errors next to the fields and what they typed still in the boxes.

**Post/Redirect/Get.** After a form is saved, we don't show a page. We answer with `redirect:/`, which tells the browser "now go to `/`". Why? If the answer to a `POST` were a page, refreshing it would send the `POST` again, and add the goal twice. After a redirect, refreshing just reloads `/`.

**Flash messages.** A redirect is a brand-new request, so how does the next page know to say "Checked in"? `RedirectAttributes.addFlashAttribute(...)` keeps a message for exactly **one** more request, then forgets it. Spring keeps it in your **session**: a small memory per browser on the server, matched to you by a cookie.

That cookie needs one setting. The first time you use a session, Tomcat doesn't know yet if your browser accepts cookies, so it also adds the session id to the address: `/goals/2;jsessionid=8A3F...`. It works, but it's ugly, and an address with a session id in it shouldn't be shared. Add this to `src/main/resources/application.yaml`, before `logging:`, so it's always a cookie:

```yaml
server:
  servlet:
    session:
      # Keep the session id in a cookie only, never in the address (;jsessionid=...)
      tracking-modes: cookie
```

## 3. THE HOME PAGE

Create a **new file**, `src/main/resources/templates/goals.html`:

```html
<!DOCTYPE html>
<html lang="en" xmlns:th="http://www.thymeleaf.org">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>My 2027 goals</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
<main>
    <h1>My 2027 goals</h1>

    <!-- One card per goal. th:each repeats this <a> for every row. -->
    <a class="card goal" th:each="row : ${rows}" th:href="@{/goals/{id}(id=${row.goal.id})}">
        <strong th:text="${row.goal.title}">Run a half marathon</strong>
        <span class="streak" th:text="|🔥 ${row.progress.currentStreak}|">🔥 3</span>
    </a>

    <p class="muted" th:if="${rows.isEmpty()}">No goals yet. Add your first one below.</p>

    <!-- The form for a new goal. th:object is the NewGoal it fills in;
         th:field="*{title}" ties a box to newGoal.title, and puts back what was typed. -->
    <form class="card" th:action="@{/goals}" th:object="${newGoal}" method="post">
        <h2>Add a goal</h2>

        <label for="title">Goal</label>
        <input id="title" th:field="*{title}" placeholder="Run a half marathon">
        <p class="error" th:if="${#fields.hasErrors('title')}" th:errors="*{title}">title can't be empty</p>

        <label for="why">Why it matters <span class="muted">(optional)</span></label>
        <textarea id="why" th:field="*{why}" rows="2" placeholder="To prove I can stick with something hard"></textarea>
        <p class="error" th:if="${#fields.hasErrors('why')}" th:errors="*{why}">why is too long</p>

        <button type="submit">Add goal</button>
    </form>
</main>
</body>
</html>
```

It's an ordinary HTML page with extra `th:` attributes. Thymeleaf runs them on the server, and the browser never sees them:

| Attribute | What it does | Here |
|---|---|---|
| `th:text` | replaces the text inside the tag | the goal's title |
| `th:each` | repeats the tag once per item | one card per goal |
| `th:href` / `th:action` | builds a link, or where a form is sent | `@{/goals/{id}(id=...)}` → `/goals/1` |
| `th:if` | only shows the tag if it's true | "No goals yet" when the list is empty |
| `th:object` + `th:field` | ties a form to an object, and each box to a field | the `NewGoal` form |
| `th:errors` | shows the error message for a field | "title can't be empty" |

`${...}` reads from the Model. `*{...}` is a shortcut inside `th:object`: `*{title}` means `${newGoal.title}`. `|...|` builds text from pieces: `|🔥 ${...}|`.

Notice the text *inside* the tags, like `Run a half marathon` or `🔥 3`. Thymeleaf replaces it, so you never see it in the app. It's there so you can open the file straight in a browser and see roughly what the page looks like, with no server running.

## 4. THE GOAL PAGE

Create a **new file**, `src/main/resources/templates/goal.html`:

```html
<!DOCTYPE html>
<html lang="en" xmlns:th="http://www.thymeleaf.org">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title th:text="${goal.title}">Goal</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
<main>
    <a th:href="@{/}">← All goals</a>

    <h1 th:text="${goal.title}">Run a half marathon</h1>
    <p class="muted" th:if="${goal.why}" th:text="${goal.why}">To prove I can stick with something hard</p>

    <!-- Messages from the last form, if there are any (see "flash" in PageController). -->
    <p class="note ok" th:if="${message}" th:text="${message}">Checked in.</p>
    <p class="note error" th:if="${error}" th:text="${error}">Something went wrong.</p>

    <!-- Progress -->
    <section class="card stats">
        <div><strong th:text="${progress.currentStreak}">3</strong>week streak</div>
        <div><strong th:text="${progress.longestStreak}">5</strong>longest</div>
        <div><strong th:text="|${progress.onTrackPercent}%|">80%</strong>on track</div>
    </section>

    <!-- This week's nudge -->
    <section class="card nudge">
        <p th:text="${nudge.nudge}">Keep going!</p>
        <p class="muted" th:text="${nudge.source == 'ai'} ? 'Your AI coach' : 'From the app (the AI coach was unavailable)'">Your AI coach</p>
    </section>

    <!-- Check in. Only shown if you haven't checked in this week yet. -->
    <form class="card" th:if="${!progress.checkedInThisWeek}"
          th:action="@{/goals/{id}/check-ins(id=${goal.id})}" method="post">
        <h2>How did this week go?</h2>
        <label class="choice"><input type="radio" name="onTrack" value="true" checked> On track</label>
        <label class="choice"><input type="radio" name="onTrack" value="false"> Not this week</label>
        <label for="note">Note <span class="muted">(optional)</span></label>
        <textarea id="note" name="note" rows="3" maxlength="1000" placeholder="Ran three times, felt strong"></textarea>
        <button type="submit">Check in</button>
    </form>
    <p class="card" th:if="${progress.checkedInThisWeek}">✅ You've checked in this week.</p>

    <!-- Milestones -->
    <section class="card">
        <h2>Milestones</h2>
        <ol class="milestones" th:unless="${milestones.isEmpty()}">
            <li th:each="m : ${milestones}" th:classappend="${m.done} ? 'done'">
                <span class="month" th:text="${months[m.month - 1]}">Jan</span>
                <span th:text="${m.title}">Run 5 km without stopping</span>
            </li>
        </ol>
        <!-- onsubmit adds the class "planning" as the form is sent. style.css then hides
             the button and shows the animation until the finished page comes back. -->
        <form class="plan" th:if="${milestones.isEmpty()}" th:action="@{/goals/{id}/milestones(id=${goal.id})}"
              method="post" onsubmit="this.classList.add('planning')">
            <p class="muted">No plan yet. The AI can break this goal into 12 monthly steps.</p>
            <button type="submit">Plan my year</button>
            <div class="planning-now" role="status">
                <!-- One letter per month, J to D. --i is each letter's place, so they light up in turn. -->
                <div class="year">
                    <span th:each="m, i : ${months}" th:style="|--i: ${i.index}|" th:text="${m.substring(0, 1)}">J</span>
                </div>
                <p>Planning your year with AI… this usually takes 10–20 seconds.</p>
            </div>
        </form>
    </section>

    <!-- Every check-in, newest first -->
    <section class="card">
        <h2>Check-ins</h2>
        <p class="muted" th:if="${checkIns.isEmpty()}">No check-ins yet.</p>
        <ul class="check-ins">
            <li th:each="c : ${checkIns}">
                <span th:text="${c.onTrack} ? '✅' : '➖'">✅</span>
                <span class="muted" th:text="|Week of ${#temporals.format(c.weekOf, 'd MMM')}|">Week of 7 Dec</span>
                <span th:if="${c.note}" th:text="${c.note}">Ran three times</span>
            </li>
        </ul>
    </section>
</main>
</body>
</html>
```

Each section of the page, and where `PageController` gets it:

| Section | Comes from |
|---|---|
| The three numbers | `ProgressController.progress(id)` |
| The nudge | `NudgeController.nudge(id)`, which asks `NudgeService`. When the nudge comes from `FallbackNudge`, the label under it says so |
| The check-in form | sent to `CheckInController.create(...)`. Hidden once there's a check-in for this week |
| Milestones, or a "Plan my year" button | `MilestoneController.list(id)`, and `create(id)` for the button |
| Every check-in | `CheckInController.list(id)` |

A few new tricks:

- **`${months[m.month - 1]}`**: the milestone's month is a number, 1 to 12. The controller sends a list of month names, and this picks the right one. Lists start at 0, so January (1) is `months[0]`.
- **`#temporals.format(c.weekOf, 'd MMM')`**: formats a date. `2026-12-07` becomes `7 Dec`.
- **`th:each="m, i : ${months}"`**: the second name, `i`, tells you where you are in the list. `i.index` is 0 for January, 1 for February, and so on. The loading animation below uses it.

### A loading animation for "Plan my year"

Planning a year takes the model 10–20 seconds, and until the answer comes back, the browser just keeps showing the old page. Without a sign that something is happening, it looks broken, and people tap the button again.

So when the form is sent, the button is replaced by the 12 months of the year, J to D, lighting up one after another, with "Planning your year with AI… this usually takes 10–20 seconds." It takes three pieces:

1. **`onsubmit="this.classList.add('planning')"`** on the form. This one line is JavaScript: as the form is sent, it adds the class `planning` to the form. The browser keeps showing the page while it waits for the answer, so the animation can play.
2. **The `planning-now` box** inside the form, already in the page but hidden. It holds one `<span>` per month, made by `th:each` from the same `months` list as the milestones. `${m.substring(0, 1)}` takes each month's first letter, and `th:style="|--i: ${i.index}|"` gives each letter its place, 0 to 11.
3. **CSS in `style.css`** (step 6) that hides the button and shows the box once the form has the class `planning`, and animates the letters. Each one waits `--i × 0.2` seconds before starting, so they light up in turn.

When the plan is saved, `PageController` redirects back to the goal page, and the browser shows that new page, milestones and all. The animation is simply gone, because it belonged to the old page.

Hiding the button has a bonus: nobody can tap it twice and plan the year twice.

The check-in form doesn't use `th:object`. It's two radio buttons and a box, so plain `name="onTrack"` and `name="note"` are enough: Spring matches each `name` to a field of `NewCheckIn`.

## 5. AN ERROR PAGE

What happens if you open `/goals/999`? `goals.get(999)` throws our `404`, as always. But right now the browser would show this:

```json
{"detail":"No goal with id 999","status":404,"title":"Not Found"}
```

That's `ValidationErrors` at work. It handles errors for **every** controller, and turns them into JSON. Fine for the API, wrong for a page. One change in `src/main/java/com/techmas/goal_tracker/web/ValidationErrors.java` makes it handle only the API's controllers.

Add this import:

```java
import org.springframework.web.bind.annotation.RestController;
```

Then replace these lines, just above the class:

```java
// @RestControllerAdvice: this class handles errors for ALL controllers,
// so we write this once instead of in every controller.
// "extends ResponseEntityExceptionHandler": start from Spring's own error
// handling, and only replace the one part we want to improve.
@RestControllerAdvice
public class ValidationErrors extends ResponseEntityExceptionHandler {
```

with:

```java
// @RestControllerAdvice: this class handles errors for our controllers,
// so we write this once instead of in every controller.
// annotations = RestController.class: only the API's controllers. Web pages
// get Spring Boot's error page instead of JSON.
// "extends ResponseEntityExceptionHandler": start from Spring's own error
// handling, and only replace the one part we want to improve.
@RestControllerAdvice(annotations = RestController.class)
public class ValidationErrors extends ResponseEntityExceptionHandler {
```

Errors on pages now go to Spring Boot's own error handling. If there's a template called `error.html`, Spring Boot uses it for any error, and fills in `status`. Create a **new file**, `src/main/resources/templates/error.html`:

```html
<!DOCTYPE html>
<html lang="en" xmlns:th="http://www.thymeleaf.org">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Something went wrong</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
<main>
    <!-- Spring Boot shows this page for any error on a page, with the status filled in. -->
    <h1 th:text="${status == 404} ? 'Not found' : 'Something went wrong'">Not found</h1>
    <p class="muted" th:text="|Error ${status}|">Error 404</p>
    <a th:href="@{/}">← Back to your goals</a>
</main>
</body>
</html>
```

The API doesn't change: `curl localhost:8080/api/goals/999` is still the same JSON `404`.

## 6. MAKE IT WORK ON A PHONE

Two things make a page work on a phone.

**The viewport line**, already in both templates:

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

Without it, a phone pretends to be a wide desktop screen and shrinks the whole page down until the text is tiny.

**A stylesheet** that works on any screen: one column that fills a phone's width but never grows wider than 560 px, with big boxes and buttons that are easy to tap. On a laptop, it's the same column, centered. It stretches to fit the screen; it doesn't switch to a different layout. Create a **new file**, `src/main/resources/static/style.css`:

```css
/* One column that fits any screen, with big tap targets. */

:root {
    --ink: #4a0a14;
    --accent: #6e0e1e;
    --pink: #f7c4d4;
    --paper: #f4efe7;
    --card: #fffaf5;
    --muted: #8a5a64;
    --line: #e7d6cf;
}

* { box-sizing: border-box; }

body {
    margin: 0;
    background: var(--paper);
    color: var(--ink);
    font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
    line-height: 1.5;
}

main { max-width: 560px; margin: 0 auto; padding: 24px 16px 64px; }

h1 { font-size: 1.8rem; margin: 12px 0 4px; }
h2 { font-size: 1.1rem; margin: 0 0 12px; }
a { color: var(--accent); }
.muted { color: var(--muted); }

.card {
    display: block;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 16px;
    margin: 16px 0;
}

/* A goal on the home page: the whole card is the link. */
.goal { display: flex; justify-content: space-between; text-decoration: none; color: var(--ink); }
.streak { white-space: nowrap; }

/* Forms */
label { display: block; margin: 12px 0 4px; font-weight: 600; }
label.choice { display: inline-block; margin-right: 16px; font-weight: normal; }
input:not([type=radio]), textarea {
    width: 100%;
    font: inherit;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 10px;
}
button {
    width: 100%;
    margin-top: 16px;
    padding: 14px;
    font: inherit;
    font-weight: 600;
    color: white;
    background: var(--accent);
    border: 0;
    border-radius: 10px;
}
.error { color: #b00020; margin: 4px 0; }
.note { padding: 12px; border-radius: 10px; }
.note.ok { background: var(--pink); }
.note.error { background: #fde2e2; }

/* Progress: three numbers side by side */
.stats { display: flex; justify-content: space-around; text-align: center; }
.stats strong { display: block; font-size: 1.6rem; }

.nudge { background: var(--pink); border-color: var(--pink); }
.nudge p { margin: 0 0 8px; }

/* Lists */
ol, ul { list-style: none; padding: 0; margin: 0; }
li { padding: 8px 0; border-top: 1px solid var(--line); }
li:first-child { border-top: 0; }
.month { display: inline-block; width: 3em; font-weight: 600; }
.done span:last-child { text-decoration: line-through; color: var(--muted); }

/* "Plan my year": while the AI plans, the form has the class "planning".
   The button is hidden, and 12 month letters light up one after another. */
.planning-now { display: none; text-align: center; }
.plan.planning button, .plan.planning > p { display: none; }
.plan.planning .planning-now { display: block; }
.year { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; margin: 8px 0 12px; }
.year span {
    width: 22px;
    height: 22px;
    line-height: 22px;
    font-size: 0.8rem;
    border-radius: 50%;
    font-weight: 600;
    background: var(--line);
    color: var(--muted);
    animation: month 2.4s ease-in-out infinite;
    animation-delay: calc(var(--i) * 0.2s);     /* J first, then F, M, ... D */
}
@keyframes month {
    0%, 40%, 100% { background: var(--line); color: var(--muted); transform: scale(1); }
    20%           { background: var(--accent); color: white; transform: scale(1.2); }
}
/* People who turn off animations in their phone's settings get the letters without the movement. */
@media (prefers-reduced-motion: reduce) {
    .year span { animation: none; }
}
```

The last part of the file is the "Plan my year" animation from step 4. `@keyframes month` describes one letter lighting up and fading. `animation-delay: calc(var(--i) * 0.2s)` starts each letter 0.2 seconds after the one before it, using the `--i` that the template gave it. And `@media (prefers-reduced-motion: reduce)` turns the movement off for anyone who has asked their phone or computer for less motion.

Files in `static` are sent as they are, at the same path: `static/style.css` is `/style.css`, which is what the templates link to.

## 7. TEST IT

Pages are tested with the same `MockMvc` as the API. Two differences: a form sends its fields one by one with `.param(...)`, not as JSON, and the answer is HTML, so we check the **template name** and the **text on the page**.

Create a **new test file**, `src/test/java/com/techmas/goal_tracker/web/PageTest.java`:

```java
package com.techmas.goal_tracker.web;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// Page tests. The same MockMvc as the API tests, but now the answers are HTML:
// we check which template was used, and what text is on the page.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PageTest {

    @Autowired
    MockMvc mvc;

    @Test
    @DisplayName("add a goal from the form → redirect home, and it's on the list")
    void addGoal() throws Exception {
        // A form sends fields one by one (param), not JSON.
        mvc.perform(post("/goals").param("title", "Read 12 books").param("why", ""))
                .andExpect(status().is3xxRedirection())                          // 302
                .andExpect(redirectedUrl("/"));

        mvc.perform(get("/"))
                .andExpect(status().isOk())
                .andExpect(view().name("goals"))                                 // goals.html
                .andExpect(content().string(containsString("Read 12 books")));
    }

    @Test
    @DisplayName("an empty title → the same page, with the error next to the field")
    void emptyTitle() throws Exception {
        mvc.perform(post("/goals").param("title", "  ").param("why", "Because"))
                .andExpect(status().isOk())                                      // no redirect
                .andExpect(view().name("goals"))
                .andExpect(content().string(containsString("title can&#39;t be empty")))
                .andExpect(content().string(containsString("Because")));         // what they typed is kept
    }

    @Test
    @DisplayName("check in from the goal page → the streak and the check-in show up")
    void checkIn() throws Exception {
        String page = goalPage();

        mvc.perform(post(page + "/check-ins").param("onTrack", "true").param("note", "Ran three times"))
                .andExpect(redirectedUrl(page))
                .andExpect(flash().attribute("message", "Checked in. See you next week!"));

        mvc.perform(get(page))
                .andExpect(view().name("goal"))
                .andExpect(content().string(containsString("Ran three times")))
                .andExpect(content().string(containsString("You&#39;ve checked in this week")))
                .andExpect(content().string(not(containsString("How did this week go?"))));   // form is gone
    }

    @Test
    @DisplayName("checking in twice → back to the page with the 409's message")
    void checkInTwice() throws Exception {
        String page = goalPage();
        mvc.perform(post(page + "/check-ins").param("onTrack", "true"));

        mvc.perform(post(page + "/check-ins").param("onTrack", "false"))
                .andExpect(redirectedUrl(page))
                .andExpect(flash().attribute("error", containsString("Already checked in")));
    }

    @Test
    @DisplayName("AI off → the goal page still works, with the fallback nudge")
    void fallbackNudge() throws Exception {
        mvc.perform(get(goalPage()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("You haven&#39;t checked in yet.")))
                .andExpect(content().string(containsString("Plan my year")))
                .andExpect(content().string(containsString("Planning your year with AI")));   // the animation, hidden until it's tapped
    }

    @Test
    @DisplayName("a goal that doesn't exist → the 404 page")
    void missingGoal() throws Exception {
        mvc.perform(get("/goals/999999"))
                .andExpect(status().isNotFound());
    }

    // Adds a goal with the form, and returns the address of its page, like /goals/1.
    private String goalPage() throws Exception {
        mvc.perform(post("/goals").param("title", "Run a half marathon").param("why", ""));
        String home = mvc.perform(get("/")).andReturn().getResponse().getContentAsString();
        // The newest goal's link is the last /goals/... on the home page.
        int at = home.lastIndexOf("href=\"/goals/");
        return home.substring(at + 6, home.indexOf('"', at + 6));
    }
}
```

Why `can&#39;t` and not `can't`? Thymeleaf **escapes** text before putting it in a page: characters that mean something in HTML, like `<` and `'`, are written as codes. The browser shows `can't`, but the HTML says `can&#39;t`. That's also why a note like `<script>...</script>` shows up as plain text instead of running.

```bash
./mvnw test
```

## 8. TRY IT

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=oracle,ai
```

Open **http://localhost:8080** in your browser.

1. **Add a goal with an empty title.** The page comes back with "title can't be empty" under the box, and whatever you typed in "Why it matters" is still there.
2. **Add a real one.** It's on the list, with 🔥 0.
3. **Open it.** You see your numbers, a nudge, the check-in form, and "Plan my year".
4. **Check in, with a note.** "Checked in. See you next week!", the streak goes up, a fresh nudge appears, and the form is replaced by "You've checked in this week".
5. **Refresh the page.** The message is gone (it was a flash), and nothing was checked in twice.
6. **Plan my year.** The button turns into the 12 months lighting up one after another while the model plans. It usually takes 10–20 seconds. Then the 12 milestones appear.
7. **Open `/goals/999`.** The error page, not JSON.

Now try it on your phone. Your phone and laptop need to be on the same Wi-Fi. Find your laptop's address on that network:

- **Mac:** `ipconfig getifaddr en0`
- **Windows:** `ipconfig`, then the "IPv4 Address" line
- **Linux:** `hostname -I`

It looks like `192.168.x.x`, with numbers where the x's are. On your phone, open `http://192.168.x.x:8080`, with your address in place of `192.168.x.x`. Check in from your phone. 📱

This only works at home, on your own Wi-Fi, and only while your laptop is running the app. On Day 21 it goes online for real.

## IF IT DOESN'T WORK

- **`Whitelabel Error Page` or `Error resolving template [goals]`:** the file isn't in `src/main/resources/templates`, or its name doesn't match what the method returns (`"goals"` → `goals.html`).
- **A page shows JSON instead of the error page:** `ValidationErrors` still handles every controller. Add `annotations = RestController.class` (step 5).
- **The address has `;jsessionid=...` in it:** the `tracking-modes: cookie` setting is missing from `application.yaml`.
- **The page has no styling:** `style.css` isn't in `src/main/resources/static`, or the template's link isn't `href="/style.css"`.
- **The goal page takes a few seconds to open:** that's `NudgeService` waiting for the model to write the nudge. The nudge is saved for the day, so the next visit is instant. After 10 seconds, `NudgeService` stops waiting and uses `FallbackNudge`.
- **The nudge says "From the app" right after "Plan my year":** the model was busy, and `NudgeService` hit its 10-second timeout. That happened to us. Refresh: fallback nudges aren't saved, so `NudgeService` asks the model again.
- **Your phone can't open it:** check both are on the same Wi-Fi (not guest Wi-Fi), and that you used `http://`, not `https://`. On a Mac, if a box asked whether Java may accept incoming connections, it needs "Allow". Some office and school networks block this completely.

## ✅ CHECKPOINT

- [ ] `./mvnw test` green
- [ ] Add a goal from the browser, and see the error for an empty title
- [ ] Check in from the goal page and watch the streak change
- [ ] It's usable on your phone

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: Docker, packing the app so it runs the same anywhere.
