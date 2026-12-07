# REST APIs

> **In one sentence:** an **API** is a menu of things your app can do, and today we will build that menu for our goal tracking app: list goals, add goals, look up goals, and delete goals.

## WHAT "REST" MEANS (IN PLAIN ENGLISH)

REST stands for **Representational State Transfer**, a fancy name for a simple idea.

A REST API uses two things everyone on the web already agrees on:

1. **An address (URL)** that names a *thing*: `/api/goals`, or `/api/goals/1` for goal number 1
2. **A verb (method)** that says what to do with it

| Method | Address | Means |
|---|---|---|
| `GET` | `/api/goals` | Give me all the goals |
| `GET` | `/api/goals/1` | Give me goal 1 |
| `POST` | `/api/goals` | Here's a new goal, save it |
| `DELETE` | `/api/goals/1` | Delete goal 1 |

Notice the addresses are all *things* (nouns), never actions. Plenty of APIs out there do use addresses like `/getGoal` or `/deleteGoal`, and they work fine, but they aren't following REST. In REST the method is already the verb, so the address only has to name the thing.

The app answers with two things: **JSON** and a **status code**.

**JSON** (JavaScript Object Notation) is a way of writing data down as plain text, so that any program in any language can read it. Each piece of data is a name paired with a value, and curly braces group the pairs that belong to one thing. Here is goal 1 from our app as JSON:

```json
{
  "id": 1,
  "title": "Run a half marathon",
  "why": "Prove I can finish hard things"
}
```

That JSON is a *representation* of the goal: a copy of what it looks like right now, not the real goal itself. Today the real goal lives in the app's memory, and from tomorrow it will live in a database. Either way, whoever calls the API only ever gets the JSON copy. This is where the name REST (Representational State Transfer) comes from: the app **transfers** a **representation** of the goal's **state**.

A **status code** is a number that says how the request went.

The status codes are standard too. They mean the same thing on every website, so nobody has to invent their own way of saying "not found":

| Code | Means |
|---|---|
| **200** OK | Here's what you asked for |
| **201** Created | Saved it |
| **204** No Content | Done, nothing to send back |
| **400** Bad Request | Your request has a problem (like an empty title) |
| **404** Not Found | That doesn't exist |

One last rule: every request stands on its own. The app doesn't remember your earlier requests, so each one has to carry everything needed to handle it.

## WHAT WE'RE BUILDING TODAY

That's the idea. Now we build it for goals, in seven steps:

1. **Add the validation library**, so the app can check what people send it
2. **Describe a goal**, so Java knows what one looks like
3. **Describe what someone sends us** to create a goal, with the rules it must follow
4. **Build the menu**: the code that answers each row of the table above
5. **Make errors helpful**, so a rejected request says what was wrong
6. **Turn on request logging**, so we can watch the app work
7. **Try it** with real requests

## 1. ADD THE VALIDATION LIBRARY

**Why:** once our API is running, anyone can send it anything: an empty title, or a title 10,000 characters long. **Validation** means checking what someone sends us *before* we use it, so bad data gets rejected at the door instead of being saved.

We could write those checks by hand with a pile of `if` statements. Instead we use a library that lets us write each rule as one short note next to the field it protects, like `@NotBlank` for "this can't be empty". You'll see those in step 3.

That library isn't part of Spring Web, the one dependency we added yesterday, so we have to add it ourselves. Remember that `pom.xml` is the shopping list of libraries our project uses. Open it, find `<dependencies>`, and add this inside it:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-validation</artifactId>
</dependency>
```

Save. VS Code asks whether to sync the Java classpath/configuration. Click **Yes** so it downloads the library. *(IntelliJ: click the little Maven ↻ icon that appears.)*

If you skip this step, the code in steps 3 and 4 will be covered in red squiggles, because Java won't know what `@NotBlank` or `@Valid` mean.

## 2. DESCRIBE A GOAL

**Why:** before the app can list, save or delete goals, Java needs to know what a goal *is*: which pieces of data it has.

First we need a place for today's code. In the file explorer, open `src/main/java/com/techmas/goal_tracker`, right-click `goal_tracker` → **New Folder** → `goal`, the same way you made `hello` yesterday. Everything about goals goes in this folder, so it's easy to find later.

Right-click `goal` → **New File** → `Goal.java`, and paste:

```java
package com.techmas.goal_tracker.goal;

// What a goal is: three pieces of data, a way to create one,
// and ways to read and change each piece.
public class Goal {

    // The fields: the data every goal has.
    // "private" means only the code inside this class can touch them directly.
    private Long id;        // its unique identifier: no two goals share one
    private String title;   // what the goal is: "Run a half marathon"
    private String why;     // the reason behind it (optional)

    // The constructor: runs when we write "new Goal(...)".
    // It takes the three values and stores them in the fields.
    public Goal(Long id, String title, String why) {
        this.id = id;
        this.title = title;
        this.why = why;
    }

    // The getters: how other code READS each piece.
    // Spring also uses these to build the JSON it sends back.
    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getWhy() { return why; }

    // The setters: how other code CHANGES a piece.
    // There is no setId on purpose: the id is how we tell goals apart,
    // so it never changes.
    public void setTitle(String title) { this.title = title; }
    public void setWhy(String why) { this.why = why; }
}
```

The class has four parts:

- **The fields**: a goal has an `id`, a `title`, and a `why`. The `id` is the goal's **unique identifier**: a number no other goal has, which is how `/api/goals/1` can mean exactly one goal. They're `private`, so other code can't reach in and change them directly.
- **The constructor**: how a new goal gets made, with `new Goal(1L, "Run a half marathon", "...")`.
- **The getters**: how other code reads each piece, like `goal.getTitle()`.
- **The setters**: how other code changes a piece, like `goal.setTitle("Run a full marathon")`. Nothing calls them yet, because today's API can't edit a goal. They're here because a goal is something that *can* change, and the class should say so from the start. There's no `setId`, because the id is how we tell goals apart. If it could change, `/api/goals/1` might point at a different goal tomorrow.

The three fields are the same three names you saw in the JSON example above. That's not a coincidence: Spring builds the JSON from the getters, so `getTitle()` becomes `"title"`.

`Goal` is the heart of the app and it will grow with it. Tomorrow we add to this same class so a database can store it.

## 3. DESCRIBE WHAT SOMEONE SENDS US

**Why:** when someone creates a goal, they don't send a complete `Goal`. They send a title and a why, but no `id`, because our app picks the id. If we let people choose their own, two goals could end up with the same number. So we need a second, smaller shape for "a goal someone is asking us to create".

This is also where the validation rules go, because this is the data coming in from outside. Remember the edge cases from the Day 2 spec? Here they are.

Right-click `goal` → **New File** → `NewGoal.java`, and paste:

```java
package com.techmas.goal_tracker.goal;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// What someone sends us to create a goal: a title and a why.
// There is no id here, because our app picks the id, not the sender.
//
// It's a record: a short way to write a class whose data never changes.
// Java writes the constructor and the methods to read each field for us.
public record NewGoal(

        // Rules for the title. These are the "edge cases" from our Day 2 spec.
        // @NotBlank: can't be missing, empty, or only spaces.
        // @Size:     can't be longer than 100 characters.
        // message:   what we tell the sender if they break the rule.
        @NotBlank(message = "title can't be empty")
        @Size(max = 100, message = "title must be 100 characters or less")
        String title,

        // The why is optional (no @NotBlank), but it still has a maximum length.
        @Size(max = 500, message = "why must be 500 characters or less")
        String why
) {}
```

**Why is NewGoal a `record` and `Goal` a class?** A `record` is a short way to write a class whose data never changes after it's created. Java writes the constructor and the methods to read each field for you, which is why there's so little code here. That fits a request perfectly: it's a snapshot of what someone sent us, and we only ever read it. A `Goal` is different. It's a thing our app keeps, and things we keep can change over time, so it gets a regular class.

One small difference you'll see in the next step: you read a record's field with just its name, `request.title()`, while a regular class uses a getter, `goal.getTitle()`.

The annotations above each field are the rules. They come from the library we added in step 1:

- `@NotBlank`: the title can't be missing, empty, or only spaces. A goal with no title is useless.
- `@Size(max = 100)`: the title can't be longer than 100 characters, so nobody can paste a whole essay into it.
- `message = "..."`: what we tell the person when they break that rule.

`why` has no `@NotBlank`, so it's optional. It only has a maximum length.

On their own these rules do nothing. They are switched on in the next step, by one word: `@Valid`.

## 4. BUILD THE MENU

**Why:** this is the API itself. So far we've only described data. Now we write the code that runs when a request arrives, with one method for each row of the table at the top of the page.

A class that answers web requests is called a **controller**, like `HelloController` yesterday. Right-click `goal` → **New File** → `GoalController.java`, and paste:

```java
package com.techmas.goal_tracker.goal;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

// a REST API for goals.
//   GET    /api/goals        → list them
//   GET    /api/goals/{id}   → one goal (404 if it doesn't exist)
//   POST   /api/goals        → create one (201 + where to find it)
//   DELETE /api/goals/{id}   → delete one (204)
// Goals live in memory for now, so they vanish when the app stops. Adding a database fixes that.

// @RestController: this class answers web requests, and what its methods
//                  return is sent back as JSON.
// @RequestMapping: every address in this class starts with /api/goals.
@RestController
@RequestMapping("/api/goals")
public class GoalController {

    // Where the goals are kept: a lookup table from an id to its goal.
    // ConcurrentHashMap is a Map that stays correct when two requests
    // arrive at the same moment.
    private final Map<Long, Goal> goals = new ConcurrentHashMap<>();

    // A counter that hands out the next free id: 1, then 2, then 3...
    // AtomicLong makes sure two requests never get the same number.
    private final AtomicLong nextId = new AtomicLong(1);

    // GET /api/goals → every goal, as a JSON list. Status 200.
    @GetMapping
    public List<Goal> list() {
        // A Map has no order, so sort by id: oldest goal first.
        return goals.values().stream().sorted((a, b) -> a.getId().compareTo(b.getId())).toList();
    }

    // GET /api/goals/1 → one goal. Status 200, or 404 if there's no such goal.
    // @PathVariable reads the 1 out of the address and puts it in "id".
    @GetMapping("/{id}")
    public Goal get(@PathVariable Long id) {
        Goal goal = goals.get(id);   // null if nothing is stored under that id
        if (goal == null) {
            // Throwing this makes Spring answer with a 404 and our message.
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No goal with id " + id);
        }
        return goal;
    }

    // POST /api/goals → create a goal from the JSON that was sent. Status 201.
    // @RequestBody turns that JSON into a NewGoal.
    // @Valid checks NewGoal's rules first. If one is broken, this method
    // never runs and the sender gets a 400.
    @PostMapping
    public ResponseEntity<Goal> create(@Valid @RequestBody NewGoal request) {
        // Build the real Goal: a fresh id, plus what the sender gave us.
        // strip() removes any spaces from the start and end of the title.
        Goal goal = new Goal(nextId.getAndIncrement(), request.title().strip(), request.why());

        // Store it under its id so we can find it again.
        goals.put(goal.getId(), goal);

        // Answer 201 Created, with the new goal's address (/api/goals/1)
        // and the goal itself as JSON.
        return ResponseEntity.created(URI.create("/api/goals/" + goal.getId())).body(goal);
    }

    // DELETE /api/goals/1 → delete one goal. Status 204, or 404 if there's no such goal.
    // @ResponseStatus sets the code for when it works: 204, "done, nothing to send back".
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        // remove() hands back the goal it removed, or null if there wasn't one.
        if (goals.remove(id) == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No goal with id " + id);
        }
    }
}
```

That's a lot at once, so here it is piece by piece.

**Where the goals are kept.** The two lines at the top of the class are the app's storage for today:

- `goals` is a `Map`: a lookup table from an id to its goal, so we can find goal 1 quickly.
- `nextId` is a counter that hands out 1, 2, 3… so every new goal gets its own id.

**Why `ConcurrentHashMap` and `AtomicLong`, not a plain map and a plain number?** A web server doesn't handle requests one at a time. Several can arrive at the same moment, and they all share this one controller. The plain versions aren't built for that:

- **`AtomicLong`**: with a plain number, "give me the next id" is really three steps: read the number, add 1, write it back. Two requests arriving together could both read `5` before either one writes `6`, and we'd get two goals with id 5. So much for a unique identifier. `nextId.getAndIncrement()` does all three steps as one action that can't be split ("atomic" means unsplittable), so every request gets a different id.
- **`ConcurrentHashMap`**: a plain `HashMap` can lose a goal, or get scrambled, if two requests change it at the same instant. `ConcurrentHashMap` does the same job but stays correct when that happens.

**What happens when the app stops?** Both of these live only in the app's memory:

- While the app runs, the counter only goes up. Even if you delete goal 1, the next goal gets id 2, never 1 again.
- When the app stops, the map and the counter are both wiped. Start it again and the counter is back at 1.

So after a restart a new goal can get id 1 again. That isn't a clash, because the old goal 1 is gone too. The real problem is that *every* goal is gone. Keep that in mind for the end of today.

**The annotations.** Each one connects a piece of the request to our code:

- `@RequestMapping("/api/goals")`: every address in this class starts with `/api/goals`, so we don't repeat it on each method
- `@GetMapping`, `@PostMapping`, `@DeleteMapping`: which method (verb) runs which piece of code. This is the "method + address" idea from the top of the page.
- `@PathVariable`: read the `1` out of `/api/goals/1`
- `@RequestBody`: turn the JSON someone sent into a `NewGoal`
- `@Valid`: check the rules in `NewGoal` *before* our code runs. If a rule is broken, `create` never runs and the person gets a **400**.

**The four methods.** Each one also picks the right status code from the table above:

- `list` returns every goal, sorted by id so they come back in the order they were created. Spring turns the list into JSON and answers **200**.
- `get` looks up one goal. If there isn't one with that id, it answers **404** instead of pretending.
- `create` builds a `Goal` from the `NewGoal` plus a fresh id, saves it, and answers **201** with the new goal and the address where it now lives (`/api/goals/1`). `strip()` trims stray spaces from around the title.
- `delete` removes a goal and answers **204**: it worked, and there's nothing to send back. If the goal didn't exist, it answers **404**.

## 5. MAKE ERRORS HELPFUL

**Why:** validation already works at this point, but out of the box, a broken rule gets an answer that only says "Bad Request". It doesn't say *which* field was wrong or *why*. Whoever is calling the API (soon, our own frontend) needs that detail to show a message like "title can't be empty" next to the right box.

This file catches every failed `@Valid` check and builds a better answer, using the `message` texts we wrote in step 3.

It isn't about goals specifically. It works for every controller we'll ever add, so it gets its own folder. Right-click `goal_tracker` → **New Folder** → `web`. Then right-click `web` → **New File** → `ValidationErrors.java`, and paste:

```java
package com.techmas.goal_tracker.web;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.util.LinkedHashMap;
import java.util.Map;

// Turns a failed @Valid into a 400 that says what's wrong:
//   { "status": 400, "detail": "Some fields need fixing", "errors": { "title": "title can't be empty" } }

// @RestControllerAdvice: this class handles errors for ALL controllers,
// so we write this once instead of in every controller.
// "extends ResponseEntityExceptionHandler": start from Spring's own error
// handling, and only replace the one part we want to improve.
@RestControllerAdvice
public class ValidationErrors extends ResponseEntityExceptionHandler {

    // Spring calls this method whenever a @Valid check fails.
    // @Override means we are replacing Spring's version of it with ours.
    // "ex" holds the details of what went wrong.
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {

        // Collect the broken rules as: field name → message.
        // For example: "title" → "title can't be empty".
        Map<String, String> errors = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors()
                // putIfAbsent keeps only the first message for each field.
                .forEach(e -> errors.putIfAbsent(e.getField(), e.getDefaultMessage()));

        // ProblemDetail is Spring's standard shape for an error answer.
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Some fields need fixing");

        // Add our list of broken rules to it, under the name "errors".
        problem.setProperty("errors", errors);

        // Send it back with status 400 Bad Request.
        return ResponseEntity.badRequest().body(problem);
    }
}
```

What it does:

- `@RestControllerAdvice`: "this class handles errors for all controllers", so we write this once, not in every controller
- The method runs whenever a `@Valid` check fails. It collects each broken field with its message, and sends them back in a **400** under `errors`.

## 6. TURN ON REQUEST LOGGING

**Why:** by default, a running Spring Boot app is quiet. After `Started GoalTrackerApplication` it prints almost nothing, even while it's answering requests, because it only reports big events like starting up or crashing. That's sensible for a real app with thousands of visitors, but while we're learning we want to *see* each request arrive and get answered.

Spring already has a **logger** built in, the part that prints those startup lines. We don't need to add anything. We only need to tell it to say more. Open `src/main/resources/application.yaml`, the settings file from yesterday, and add the last three lines:

```yaml
spring:
  application:
    name: goal-tracker

logging:
  level:
    web: debug
```

- `logging` → `level` sets how much detail the logger prints. The default is `info`: only the important events.
- `web: debug` turns the detail up, but only for the web part of Spring, the part that handles requests. Everything else stays quiet.

In YAML the indentation is the structure: use two spaces per level, never tabs.

## 7. TRY IT

**Why:** a browser's address bar can only send `GET` requests, so it can't add or delete a goal. **curl** is a terminal tool that can send any kind of request, which lets us test the whole menu before a frontend exists.

Stop the app if it's still running from yesterday, and start it again so it picks up the new code and the new setting. Then open a second terminal, and keep the first one in view:

```bash
# add a goal
curl -X POST localhost:8080/api/goals -H "Content-Type: application/json" -d '{"title":"Run a half marathon","why":"Prove I can finish hard things"}'

# list goals
curl localhost:8080/api/goals

# ask for one that doesn't exist
curl localhost:8080/api/goals/999

# break the rules on purpose
curl -X POST localhost:8080/api/goals -H "Content-Type: application/json" -d '{"title":""}'
```

Reading the first command: `-X POST` picks the method, `-H "Content-Type: application/json"` tells the app that what we're sending is JSON, and `-d` is the JSON itself. The plain `curl` commands with none of that are `GET` requests.

The last two fail on purpose. An API that only works when everything goes right isn't finished, so we check that it says no properly too.

That last one should answer:

```json
{"detail":"Some fields need fixing","status":400,"title":"Bad Request","errors":{"title":"title can't be empty"}}
```

**Now look at the first terminal**, where the app is running. Each request you sent left a few lines behind. With the timestamps trimmed off, adding a goal looks like this:

```
POST "/api/goals", parameters={}
Mapped to com.techmas.goal_tracker.goal.GoalController#create(NewGoal)
Read "application/json;charset=UTF-8" to [NewGoal[title=Run a half marathon, why=Prove I can finish hard things]]
Completed 201 CREATED
```

That's the whole trip of one request: the method and address that arrived, which of our methods Spring picked to handle it, the JSON being turned into a `NewGoal`, and the status code sent back. Find the lines for your other requests too. They end in `Completed 404 NOT_FOUND` and `Completed 400 BAD_REQUEST`.

**Want to see the status codes?** Add `-i` right after `curl`. The first line of the answer is the code, like `HTTP/1.1 201`.

**On Windows?** Use `curl.exe` instead of `curl`, and swap the single quotes around the JSON for double quotes with the inner ones escaped.

## ⚠️ THE CATCH

Stop the app and start it again. **Your goals are gone.** They only lived in the app's memory. Tomorrow we give them a real home.

## IF IT DOESN'T WORK

- **Red squiggles under `@NotBlank` or `@Valid`:** the validation library hasn't downloaded. Check step 1 is saved inside `<dependencies>`, then command palette (**Cmd/Ctrl+Shift+P**) → **Java: Reload Projects**.
- **`404` on `/api/goals`:** the app is still running yesterday's code. Stop it and start it again.
- **`The declared package does not match the expected package`:** the file is in the wrong folder. The first line of the file says where it belongs.

## ✅ CHECKPOINT

- [ ] `POST` a goal and get **201** back with an `id`
- [ ] `GET /api/goals` lists it
- [ ] An empty title gets a **400** that says why
- [ ] `GET /api/goals/999` gets a **404**

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).
