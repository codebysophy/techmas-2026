# Data modeling

> **In one sentence:** before you store anything, decide what *things* your app has and how they connect. Then a database can remember them, even after the app restarts.

## THE IDEA: THINGS AND HOW THEY CONNECT

Yesterday ended with a catch: stop the app and every goal is gone, because they only lived in the app's memory. The fix is a **database**: a program whose whole job is to keep data safe on disk and hand it back when asked.

But a database can't store "goals" until we tell it exactly what a goal looks like. Deciding that is called **data modeling**, and it happens on paper before it happens in code.

Look at the Day 2 user stories and circle the nouns. For us that's:

- a **Goal**: "Run a half marathon"
- a **Check-in**: "Week of Nov 30: on track. Ran 3 times."

Then ask: how do they connect? **One goal has many check-ins. Each check-in belongs to exactly one goal.** That's called a **one-to-many** relationship, and it's the most common one you'll ever model.

```
┌──────────────────┐          ┌──────────────────────┐
│ GOAL             │          │ CHECK_IN             │
├──────────────────┤ 1  many  ├──────────────────────┤
│ id          PK   │◄─────────│ goal_id     FK       │
│ title            │          │ id          PK       │
│ why              │          │ week_of   (a Monday) │
│ created_at       │          │ on_track  (yes/no)   │
└──────────────────┘          │ note                 │
                              │ created_at           │
                              └──────────────────────┘
```

The kind of database we're using stores everything in tables. Here is what the `GOAL` table looks like with two goals in it:

| id | title | why | created_at |
|---|---|---|---|
| 1 | Run a half marathon | Prove I can finish hard things | 2026-12-08 09:15 |
| 2 | Read 12 books | Spend less time on my phone | 2026-12-08 09:20 |

And the words for the parts:

- **Table:** everything of one kind, kept together. All the goals are in the `GOAL` table, all the check-ins in the `CHECK_IN` table.
- **Row:** one of those things. Goal 1 is a row.
- **Column:** one fact that every row has, like `title`.
- **PK, primary key:** the column that tells rows apart (`id`). It's the same **unique identifier** idea as yesterday.
- **FK, foreign key:** a column that points at a row in another table (`goal_id`)

Notice where the connection is written down: on the check-in, not on the goal. A goal row has no list of its check-ins. Instead, every check-in row carries the id of the goal it belongs to. To find goal 1's check-ins, the database looks for every check-in whose `goal_id` is 1. A goal can then have zero check-ins or five hundred without its own row ever changing.

**One design choice that saves us later:** `week_of` is always the *Monday* of the week. So "did I check in this week?" is one exact match, and we can make the database refuse two check-ins for the same goal in the same week.

## WHAT WE'RE BUILDING TODAY

That's the model. Now we turn it into code, in ten steps:

1. **Add the database libraries**, so the app can talk to a database at all
2. **Tell the app where the database is**, in the settings file
3. **Turn `Goal` into a table**, by adding to yesterday's class
4. **Add a repository for goals**: the code that saves and loads them
5. **Describe a check-in**, our second table, and what someone sends to create one
6. **Add a repository for check-ins**
7. **Update the goal API** to use the database instead of yesterday's `Map`
8. **Build the check-in API**: two new endpoints
9. **Try it** with real requests
10. **See your tables**, as actual rows in the database

From step 3 until the end of step 8 you may see some red squiggles, because the files use each other and they aren't all in yet. That's fine.

## 1. ADD THE DATABASE LIBRARIES

**Why:** out of the box, our app has no idea what a database is. We need two things: a database, and a library that lets Java talk to it.

In `pom.xml`, inside `<dependencies>`, add:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-h2console</artifactId>
</dependency>
<dependency>
    <groupId>com.h2database</groupId>
    <artifactId>h2</artifactId>
    <scope>runtime</scope>
</dependency>
```

Save, and click **Yes** when VS Code asks to sync, like yesterday.

What each one is:

- **`spring-boot-starter-data-jpa`**: databases speak a language called **SQL** (Structured Query Language). **JPA** (Jakarta Persistence API) is the library that writes the SQL for us. We describe our data as ordinary Java classes, and JPA turns each class into a table and each object into a row. That's why you'll write almost no SQL today.
- **`h2`**: the database itself. **H2** is a small database that runs inside our app, so there's nothing to install or sign up for. Perfect for building. 
- **`spring-boot-h2console`**: a web page for looking inside H2. We use it in step 10.

**What does `<scope>runtime</scope>` mean?** A dependency can be needed at two different moments:

- **When the code is compiled**: our Java files `import` something from the library, so Java needs it to understand our code. `spring-boot-starter-data-jpa` is like this. You'll see `Goal.java` import from it in step 3.
- **Only when the app is running**: none of our files import it, but it has to be there to do the work once the app starts. H2 is like this.

`runtime` marks H2 as the second kind. Maven includes it when the app runs, but keeps it out of reach while compiling, so we couldn't `import` an H2 class even by accident.

**What if we left that line out?** Nothing would break. The app would compile, start, and save goals exactly the same. Without the line, Maven uses its default, which makes the library available at both moments, so our Java files *could* then import H2's classes directly. `runtime` is a guardrail, not a requirement: it stops anyone (us, or AI-written code) from writing Java that only works with H2.

**Why that matters tomorrow.** Look through today's code when you're done: the word "H2" never appears in any Java file. Our code only uses JPA, and JPA is the one that talks to the database. It finds out which database from the settings file.

So the chain is: our code → JPA → H2. Tomorrow it becomes: our code → JPA → Oracle. Only the last link changes, and our code never touched that link, which is why no Java has to change.

## 2. TELL THE APP WHERE THE DATABASE IS

**Why:** the libraries are in, but the app doesn't know which database to use, where it lives, or what to do when it starts. Those are settings, so they go in the settings file.

Open `src/main/resources/application.yaml` and replace everything in it with this (the `name` and `logging` parts are already there from before):

```yaml
spring:
  application:
    name: goal-tracker
  datasource:
    url: jdbc:h2:file:./data/goals
  jpa:
    hibernate:
      ddl-auto: update
    open-in-view: false
  h2:
    console:
      enabled: true

logging:
  level:
    web: debug
```

The new settings, one at a time:

- `datasource` → `url` is the address of the database. Read it left to right: `jdbc` (Java Database Connectivity, the standard way Java reaches any database), then `h2` (which database), then `file:./data/goals` (keep it in a file called `goals`, in a `data` folder inside the project). 
- `ddl-auto: update` means "when the app starts, compare my Java classes to the tables, and create or adjust the tables to match." This is why we never have to write `CREATE TABLE` ourselves. (**Hibernate** is the engine inside JPA that does the actual work, which is why the setting sits under its name.)
- `open-in-view: false` switches off an old default that holds on to a database connection longer than it needs to. Spring prints a warning on every start until you choose, so we choose.
- `h2` → `console` → `enabled: true` turns on the web page from step 1.

In YAML the indentation is the structure: use two spaces per level, never tabs.

**One more line, and don't skip it.** H2 keeps your goals in a new `data` folder inside the project. Open `.gitignore` and add this at the bottom, so your database never gets uploaded to GitHub:

```
/data/
```

Code belongs in Git. Data doesn't: it's yours, it changes every time you use the app, and one day it will hold things you don't want public.

## 3. TURN GOAL INTO A TABLE

**Why:** JPA turns classes into tables, but only the classes we mark, and it needs a few facts a plain class doesn't say: which field is the primary key, and what rules each column has.

So we keep yesterday's `Goal` and add to it. A class that JPA maps to a table is called an **entity**. Open `goal/Goal.java`. There are five changes, from the top of the file to the bottom. The setters at the end stay exactly as they are.

**Change 1: add the imports.** Under the `package` line at the very top, add:

```java
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.persistence.*;

import java.time.Instant;
```

`jakarta.persistence` is JPA. This is where every annotation we're about to use comes from.

**Change 2: mark the class as a table.** Directly above `public class Goal {`, add two annotations:

```java
// @Entity:            "this class is a table". JPA creates a GOAL table for it.
// @JsonPropertyOrder: the order the fields appear in when a goal is sent as JSON.
@Entity
@JsonPropertyOrder({"id", "title", "why", "createdAt"})
public class Goal {
```

`@Entity` is the one that matters most today. Without it, JPA ignores the class completely.

**Change 3: give each field its column rules, and add `createdAt`.** Yesterday the fields were three plain lines:

```java
    private Long id;        // its unique identifier: no two goals share one
    private String title;   // what the goal is: "Run a half marathon"
    private String why;     // the reason behind it (optional)
```

Replace those three lines with:

```java
    // @Id:             this field is the primary key.
    // @GeneratedValue: the database picks the number (1, 2, 3...) when the
    //                  row is saved. Until then, id is empty (null).
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // @Column sets rules the DATABASE enforces on this column:
    // nullable = false → a row can't be saved without a title.
    // length = 100     → the column holds at most 100 characters.
    @Column(nullable = false, length = 100)
    private String title;

    // No "nullable = false" here, so the why is still optional.
    @Column(length = 500)
    private String why;

    // When the goal was created. Instant is an exact moment in time.
    // Instant.now() fills it in the moment a new Goal is made.
    // updatable = false → once saved, this column never changes.
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
```

The three fields are the same ones as before. What's new is the annotations above them, which are notes to JPA the same way `@GetMapping` is a note to Spring:

- `@Id` + `@GeneratedValue`: `id` is the primary key, and the database picks the number
- `@Column(nullable = false, length = 100)`: the database itself refuses a missing or too-long title

**What is `strategy = GenerationType.IDENTITY`?** `@GeneratedValue` says "something else picks the id." The `strategy` says *who*, and JPA offers a few choices:

- `IDENTITY`: the database's own counter, built into the `id` column. Each new row gets the next number at the moment it's saved.
- `SEQUENCE`: a separate counter object that lives in the database, which JPA asks for numbers ahead of time.
- `UUID`: no counter at all. Each id is a long random value like `3f2a9c1e-...`, so the type would be a `UUID` and not a `Long`.
- `AUTO`: let JPA choose for you. This is what you get if you leave `strategy` out.

We use `IDENTITY` because it's the simplest to picture (the column counts 1, 2, 3 on its own) and it works the same in H2 today and in Oracle tomorrow. It's also the database version of yesterday's `AtomicLong`: one counter, safe when two requests arrive together, except this one survives a restart.

One effect you'll see in step 7: because the number is only picked when the row is saved, a new `Goal` has no id until we call `save`.

And there's a fourth field, `createdAt`, matching `created_at` in the diagram. JPA translates between Java's naming style (`createdAt`) and the database's (`created_at`) on its own.

**Change 4: change the constructors.** Yesterday there was one, and it took an id:

```java
    public Goal(Long id, String title, String why) {
        this.id = id;
        this.title = title;
        this.why = why;
    }
```

Replace it with these two:

```java
    // JPA needs an empty constructor. When it loads a row, it makes an
    // empty Goal first and then fills in the fields.
    // "protected" keeps the rest of our code from using it by accident.
    protected Goal() {}

    // The constructor OUR code uses. No id: the database picks it now.
    public Goal(String title, String why) {
        this.title = title;
        this.why = why;
    }
```

Two things happened. The `id` parameter and the `this.id = id;` line are gone, because we no longer choose the id. Yesterday our `AtomicLong` counter handed out ids, and it started again from 1 on every restart. Now the database hands them out, and the database remembers where it got to.

And there's a new, empty constructor that we will never call ourselves. It's there for JPA, which builds a `Goal` from a database row by making an empty one first and then filling in each field.

**Change 5: add a getter for `createdAt`.** Under the three getters that are already there, add a fourth:

```java
    public Instant getCreatedAt() { return createdAt; }
```

Spring builds the JSON from the getters, so this one line is what makes `"createdAt"` show up when a goal is sent back. There's no `setCreatedAt`, for the same reason there's no `setId`: it should never change.

**The finished file.** Check yours against this, or paste it over the whole file if something doesn't match:

```java
package com.techmas.goal_tracker.goal;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.persistence.*;

import java.time.Instant;

// A Goal is now a table. Each field is a column; each Goal is a row.

// @Entity:            "this class is a table". JPA creates a GOAL table for it.
// @JsonPropertyOrder: the order the fields appear in when a goal is sent as JSON.
@Entity
@JsonPropertyOrder({"id", "title", "why", "createdAt"})
public class Goal {

    // @Id:             this field is the primary key.
    // @GeneratedValue: the database picks the number (1, 2, 3...) when the
    //                  row is saved. Until then, id is empty (null).
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // @Column sets rules the DATABASE enforces on this column:
    // nullable = false → a row can't be saved without a title.
    // length = 100     → the column holds at most 100 characters.
    @Column(nullable = false, length = 100)
    private String title;

    // No "nullable = false" here, so the why is still optional.
    @Column(length = 500)
    private String why;

    // When the goal was created. Instant is an exact moment in time.
    // Instant.now() fills it in the moment a new Goal is made.
    // updatable = false → once saved, this column never changes.
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    // JPA needs an empty constructor. When it loads a row, it makes an
    // empty Goal first and then fills in the fields.
    // "protected" keeps the rest of our code from using it by accident.
    protected Goal() {}

    // The constructor OUR code uses. No id: the database picks it now.
    public Goal(String title, String why) {
        this.title = title;
        this.why = why;
    }

    // The getters. Spring still builds the JSON from these.
    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getWhy() { return why; }
    public Instant getCreatedAt() { return createdAt; }

    // The setters. Still no setId, and no setCreatedAt either:
    // neither of those should ever change.
    public void setTitle(String title) { this.title = title; }
    public void setWhy(String why) { this.why = why; }
}
```

**Didn't we already limit the title and the why on Day 7?** Yes, in `NewGoal`. Now the same limits appear a second time, on the columns:

| Field | In `NewGoal` (Day 7) | In `Goal` (today) |
|---|---|---|
| `title` | `@NotBlank` and `@Size(max = 100)` | `@Column(nullable = false, length = 100)` |
| `why` | `@Size(max = 500)` | `@Column(length = 500)` |

That's on purpose, because the two do different jobs:

- **The `NewGoal` annotations** run when a request comes in. If the title is empty, or the title or why is too long, the sender gets a **400** with our message, and nothing reaches the database.
- **The `@Column` annotations** tell the database how to build the table: `title` can't be left out and holds at most 100 characters, and `why` holds at most 500. If anything ever tries to store more, the database itself refuses.

`NewGoal` only checks goals coming in through our API. The column limits apply however the data gets there, including someone typing SQL straight into the database.

`GoalController` may turn red at this point, because it still calls the old three-part constructor. We will fix it in step 7.

## 4. ADD A REPOSITORY FOR GOALS

**Why:** we have a table, but nothing that puts rows into it or gets them out. Yesterday that job belonged to the `Map` inside the controller. Today it gets its own piece of code, called a **repository**: the one place in the app that saves and loads goals.

Right-click `goal` → **New File** → `GoalRepository.java`, and paste:

```java
package com.techmas.goal_tracker.goal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

// The repository: how the app saves and loads goals.
//
// It's an interface: a list of methods with no code inside them.
// We never write the class behind it. Spring writes it for us when the
// app starts, including the SQL.
//
// "extends JpaRepository<Goal, Long>" means: a repository for Goal,
// whose id is a Long. That one line gives us save, findById, findAll,
// delete and more, for free.
public interface GoalRepository extends JpaRepository<Goal, Long> {

    // One extra method of our own. Spring reads the NAME and writes the
    // query from it: find all goals, ordered by id, ascending (1, 2, 3...).
    List<Goal> findAllByOrderByIdAsc();
}
```

This is the shortest file of the day, and it does the most:

- It's an **interface**, not a class. An interface only *names* methods. It says what can be done, not how. Normally you'd then write a class that does the work. Here Spring writes that class for you when the app starts.
- `extends JpaRepository<Goal, Long>` is where the free methods come from. The two names in the angle brackets tell Spring which entity this repository is for (`Goal`) and what type its id is (`Long`).
- `findAllByOrderByIdAsc` is a method we added. There's no code in it and there never will be. Spring reads the method *name* as a sentence, "find all, order by id, ascending", and builds the query to match.

## 5. DESCRIBE A CHECK-IN

**Why:** goals are done, but the diagram at the top has a second table, `CHECK_IN`, and there's no code for it yet. A check-in needs the same two files a goal has:

- `CheckIn.java`: the check-in we store in the database, like `Goal.java`
- `NewCheckIn.java`: what someone sends us to create one, like `NewGoal.java`

Check-ins get their own folder, the way goals did. Right-click `goal_tracker` → **New Folder** → `checkin`. Then right-click `checkin` → **New File** → `CheckIn.java`, and paste:

```java
package com.techmas.goal_tracker.checkin;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.techmas.goal_tracker.goal.Goal;
import jakarta.persistence.*;

import java.time.Instant;
import java.time.LocalDate;

// A check-in: "how did this week go?" One row per goal per week.
// Many check-ins belong to one goal: that's the @ManyToOne below.

// @Table(uniqueConstraints = ...): a rule for the whole table. No two rows
// may have the same goal_id AND the same week_of. In other words:
// one check-in per goal per week, enforced by the database itself.
@Entity
@JsonPropertyOrder({"id", "goalId", "weekOf", "onTrack", "note", "createdAt"})
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"goal_id", "week_of"}))
public class CheckIn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // The connection to the goal. This is the arrow in the diagram.
    // @ManyToOne:       many check-ins point at one goal.
    // optional = false: a check-in can't exist without a goal.
    // fetch = LAZY:     don't load the whole goal from the database
    //                   until some code actually asks for it.
    // @JoinColumn:      the foreign key column is called goal_id.
    // @JsonIgnore:      leave this field out of the JSON. Otherwise every
    //                   check-in would carry a full copy of its goal.
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "goal_id")
    private Goal goal;

    // Always the Monday of the week, so "this week" means one row.
    // LocalDate is a calendar date with no time of day: 2026-12-07.
    @Column(name = "week_of", nullable = false)
    private LocalDate weekOf;

    // Was the week on track? true or false, never empty.
    @Column(nullable = false)
    private boolean onTrack;

    // A few words about the week. Optional.
    @Column(length = 1000)
    private String note;

    // The exact moment the check-in was saved.
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    // The empty constructor JPA needs, same as in Goal.
    protected CheckIn() {}

    public CheckIn(Goal goal, LocalDate weekOf, boolean onTrack, String note) {
        this.goal = goal;
        this.weekOf = weekOf;
        this.onTrack = onTrack;
        this.note = note;
    }

    public Long getId() { return id; }
    public Goal getGoal() { return goal; }

    // The JSON shows just the goal's id ("goalId": 1) instead of the whole goal.
    public Long getGoalId() { return goal.getId(); }

    public LocalDate getWeekOf() { return weekOf; }

    // For a true/false field the getter starts with "is", not "get".
    public boolean isOnTrack() { return onTrack; }

    public String getNote() { return note; }
    public Instant getCreatedAt() { return createdAt; }
}
```

Most of this is the same shape as `Goal`: an `@Entity` with an `@Id`, some `@Column` rules, an empty constructor for JPA, and getters. Three parts are new.

**The connection.** In Java, a check-in holds its whole `Goal` object. In the database, it only holds a number: the goal's id, in a column called `goal_id`. Three annotations describe that translation:

- `@ManyToOne`: "many check-ins → one goal", the relationship from the diagram
- `@JoinColumn(name = "goal_id")`: the name of the foreign key column
- `@JsonIgnore` plus `getGoalId()`: when a check-in is sent as JSON, show `"goalId": 1` and not a full copy of the goal. Whoever asked for goal 1's check-ins already knows which goal they belong to.

**The one-per-week rule.** `@UniqueConstraint` at the top tells the database to refuse a second row with the same `goal_id` and `week_of`. This is the payoff of always storing a Monday: "same week" becomes "same date", and a database is very good at spotting two identical values.

**Two kinds of time.** `weekOf` is a `LocalDate`: a calendar date like `2026-12-07`, with no time of day, because a week doesn't have one. `createdAt` is an `Instant`: the exact moment something happened. Pick the type that matches what you mean, and a whole family of bugs never shows up.

There are no setters here at all. A check-in is a record of how a week went, and our app has no way to edit one, so the class doesn't offer one.

Now what someone sends us. Right-click `checkin` → **New File** → `NewCheckIn.java`, and paste:

```java
package com.techmas.goal_tracker.checkin;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

// What someone sends us to check in. A record, like NewGoal:
// a snapshot of a request that we only ever read.
//
// There is no goal id here: it comes from the address (/api/goals/1/check-ins).
public record NewCheckIn(

        // @NotNull: this field must be there.
        // It's "Boolean" with a capital B, not "boolean", on purpose.
        // A capital-B Boolean can be empty (null), so we can tell
        // "they forgot it" apart from "they said false".
        @NotNull(message = "say whether you're on track (true or false)")
        Boolean onTrack,

        // Optional, with a maximum length.
        @Size(max = 1000, message = "note must be 1000 characters or less")
        String note,

        // Optional. Leave it out to check in for this week.
        // @PastOrPresent: today or earlier. No checking in for next week.
        @PastOrPresent(message = "you can't check in for a future week")
        LocalDate date
) {}
```

These are the same kind of rules as in `NewGoal`, with two new ones:

- `@NotNull`: the field has to be there. (`@NotBlank` from yesterday only works on text.)
- `@PastOrPresent`: the date can be today or earlier, never in the future.

**Why `Boolean` here, when `CheckIn` uses `boolean`?** Java has two versions of true/false. Lowercase `boolean` is always either `true` or `false`, so if someone left `onTrack` out of their request, Java would quietly fill in `false`, and we'd save "not on track" for someone who never said so. Capital-B `Boolean` has a third possibility, empty (`null`), which lets `@NotNull` catch the missing answer and ask for it. Once we've checked it's there, the stored `CheckIn` can use the simpler lowercase one.

## 6. ADD A REPOSITORY FOR CHECK-INS

**Why:** check-ins need saving and loading too, and every table gets its own repository.

Right-click `checkin` → **New File** → `CheckInRepository.java`, and paste:

```java
package com.techmas.goal_tracker.checkin;

import com.techmas.goal_tracker.goal.Goal;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

// How the app saves and loads check-ins.
// Again, Spring reads each method name and writes the query.
public interface CheckInRepository extends JpaRepository<CheckIn, Long> {

    // "find by goal, order by weekOf, descending":
    // one goal's check-ins, newest week first.
    List<CheckIn> findByGoalOrderByWeekOfDesc(Goal goal);

    // "exists by goal and weekOf": true if this goal already has
    // a check-in for that week.
    boolean existsByGoalAndWeekOf(Goal goal, LocalDate weekOf);

    // "delete by goal": remove every check-in that belongs to this goal.
    void deleteByGoal(Goal goal);
}
```

Yes, Spring really does read the method *name* and build the query from it. The names are built from the entity's field names (`goal`, `weekOf`) joined with a small set of words Spring understands: `findBy`, `existsBy`, `deleteBy`, `And`, `OrderBy`, `Asc`, `Desc`. Misspell a field name and the app refuses to start, with an error telling you which name it couldn't match. That's much better than finding out later.

## 7. UPDATE THE GOAL API

**Why:** `GoalController` still keeps goals in yesterday's `Map`. The API itself doesn't change: same addresses, same methods, same status codes. Only what happens behind it changes. Each method now asks the repository instead of the map.

Open `goal/GoalController.java`. There are seven changes, from the top of the file to the bottom. In each one, the annotations above the method (`@GetMapping`, `@PostMapping` and so on) stay as they are. Only the inside changes.

**Change 1: swap the imports.** Three imports were only there for the `Map` and the counter. Delete them:

```java
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
```

And add these two with the others:

```java
import com.techmas.goal_tracker.checkin.CheckInRepository;
import org.springframework.transaction.annotation.Transactional;
```

**Change 2: replace the storage.** Yesterday the goals lived in these two fields at the top of the class:

```java
    private final Map<Long, Goal> goals = new ConcurrentHashMap<>();

    private final AtomicLong nextId = new AtomicLong(1);
```

Replace them (and their comments) with:

```java
    // The Map and the AtomicLong are gone. The two repositories replace them.
    private final GoalRepository goals;
    private final CheckInRepository checkIns;

    // We never write "new GoalRepository()". Spring creates the repositories
    // and passes them in here when it creates this controller.
    public GoalController(GoalRepository goals, CheckInRepository checkIns) {
        this.goals = goals;
        this.checkIns = checkIns;
    }
```

The field is still called `goals`, but it's a `GoalRepository` now, not a `Map`. The counter has no replacement at all, because the database hands out ids.

**How does the controller get its repositories?** Nowhere do we write `new GoalRepository()`. We list what the controller needs as constructor parameters, and Spring, which creates both the repositories and the controller, passes them in. This is called **dependency injection**: instead of each class building the things it depends on, it asks for them and gets handed them. You'll see this pattern in every Spring class from now on.

**Change 3: `list`.** Yesterday it sorted the goals itself:

```java
        return goals.values().stream().sorted((a, b) -> a.getId().compareTo(b.getId())).toList();
```

Replace that line (and the comment above it) with:

```java
        return goals.findAllByOrderByIdAsc();
```

That's the method we added to the repository in step 4. Yesterday we sorted in Java. Now the database sorts the goals before they ever reach us.

**Change 4: `get`.** Yesterday it looked in the map and checked for `null`:

```java
        Goal goal = goals.get(id);   // null if nothing is stored under that id
        if (goal == null) {
            // Throwing this makes Spring answer with a 404 and our message.
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No goal with id " + id);
        }
        return goal;
```

Replace everything inside the method with one line:

```java
        return goals.findById(id).orElseThrow(() -> notFound(id));
```

`findById` doesn't return a `Goal`. It returns an `Optional<Goal>`: a box that either holds a goal or is empty. That replaces the `if (goal == null)` check, and it's safer, because you can't forget to look inside the box. `orElseThrow` means "give me what's inside, or throw this error if there's nothing." (`notFound` will be red until change 7.)

**Change 5: `create`.** Yesterday it picked an id and put the goal in the map:

```java
        Goal goal = new Goal(nextId.getAndIncrement(), request.title().strip(), request.why());

        goals.put(goal.getId(), goal);
```

Replace those two lines (and their comments) with:

```java
        // save() stores the goal as a new row and hands it back,
        // now with the id the database picked.
        Goal goal = goals.save(new Goal(request.title().strip(), request.why()));
```

We make a `Goal` with no id, using the new constructor from step 3, and `save` hands back the stored goal with the id the database chose. The `return` line under it stays the same.

**Change 6: `delete`.** Yesterday it was one remove:

```java
        if (goals.remove(id) == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No goal with id " + id);
        }
```

Replace everything inside the method with:

```java
        Goal goal = get(id);            // reuses the method above, 404 included
        checkIns.deleteByGoal(goal);    // first the check-ins that point at the goal
        goals.delete(goal);             // then the goal itself
```

And add `@Transactional` above the method, under `@ResponseStatus`:

```java
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id) {
```

Deleting a goal now has two things to remove, in a fixed order. The check-ins go first, because the database won't let us delete a goal while check-in rows still point at it. That's the foreign key doing its job: no check-in can ever be left pointing at a goal that doesn't exist.

**What `@Transactional` is for.** Those are two separate deletes. Imagine the first one works and then something fails before the second: the check-ins are gone but the goal is still there. A **transaction** groups several database changes into one all-or-nothing action. If anything fails partway, the database undoes what was already done, as if nothing had happened.

**Change 7: add `notFound`.** At the bottom of the class, just before the last `}`, add a new method:

```java
    // The 404 for "no such goal", in one place.
    // It's public and static so CheckInController can use it too.
    public static ResponseStatusException notFound(Long id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "No goal with id " + id);
    }
```

Yesterday the "No goal with id" error was written out twice, in `get` and in `delete`. Now it's in one method, and the check-in controller in the next step borrows it, so every "no such goal" answer in the app reads the same.

**The finished file.** It's shorter than yesterday's, because the repository does the work the map, the counter and the sorting did. Check yours against this, or paste it over the whole file if something doesn't match:

```java
package com.techmas.goal_tracker.goal;

import com.techmas.goal_tracker.checkin.CheckInRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.List;

// The same API as yesterday, now backed by a database.
//   GET    /api/goals        → list them
//   GET    /api/goals/{id}   → one goal (404 if it doesn't exist)
//   POST   /api/goals        → create one (201 + where to find it)
//   DELETE /api/goals/{id}   → delete one and its check-ins (204)
@RestController
@RequestMapping("/api/goals")
public class GoalController {

    // The Map and the AtomicLong are gone. The two repositories replace them.
    private final GoalRepository goals;
    private final CheckInRepository checkIns;

    // We never write "new GoalRepository()". Spring creates the repositories
    // and passes them in here when it creates this controller.
    public GoalController(GoalRepository goals, CheckInRepository checkIns) {
        this.goals = goals;
        this.checkIns = checkIns;
    }

    // GET /api/goals → every goal, oldest first. The database does the sorting now.
    @GetMapping
    public List<Goal> list() {
        return goals.findAllByOrderByIdAsc();
    }

    // GET /api/goals/1 → one goal, or 404.
    // findById gives back a box that either holds the goal or is empty.
    // orElseThrow opens it: hand over the goal, or throw our 404 if it's empty.
    @GetMapping("/{id}")
    public Goal get(@PathVariable Long id) {
        return goals.findById(id).orElseThrow(() -> notFound(id));
    }

    // POST /api/goals → create a goal. Status 201.
    @PostMapping
    public ResponseEntity<Goal> create(@Valid @RequestBody NewGoal request) {
        // save() stores the goal as a new row and hands it back,
        // now with the id the database picked.
        Goal goal = goals.save(new Goal(request.title().strip(), request.why()));
        return ResponseEntity.created(URI.create("/api/goals/" + goal.getId())).body(goal);
    }

    // DELETE /api/goals/1 → delete the goal AND its check-ins. Status 204, or 404.
    // @Transactional: the two deletes below count as one action.
    // Either both happen, or neither does.
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id) {
        Goal goal = get(id);            // reuses the method above, 404 included
        checkIns.deleteByGoal(goal);    // first the check-ins that point at the goal
        goals.delete(goal);             // then the goal itself
    }

    // The 404 for "no such goal", in one place.
    // It's public and static so CheckInController can use it too.
    public static ResponseStatusException notFound(Long id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "No goal with id " + id);
    }
}
```

## 8. BUILD THE CHECK-IN API

**Why:** check-ins have a table and a repository, but no way for anyone to reach them yet. They need their own endpoints:

| Method | Address | Means |
|---|---|---|
| `POST` | `/api/goals/1/check-ins` | Check in on goal 1 for this week |
| `GET` | `/api/goals/1/check-ins` | All of goal 1's check-ins, newest first |

Look at the address: `/api/goals/1/check-ins`. A check-in always belongs to a goal, so its address sits *inside* that goal's address. The URL tells you the relationship the same way the diagram does.

Right-click `checkin` → **New File** → `CheckInController.java`, and paste:

```java
package com.techmas.goal_tracker.checkin;

import com.techmas.goal_tracker.goal.Goal;
import com.techmas.goal_tracker.goal.GoalController;
import com.techmas.goal_tracker.goal.GoalRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

// The API for check-ins.
//   GET  /api/goals/{goalId}/check-ins  → this goal's check-ins, newest first
//   POST /api/goals/{goalId}/check-ins  → check in for this week (409 if you already did)

// {goalId} in the address is a blank that gets filled in by each request:
// /api/goals/1/check-ins, /api/goals/2/check-ins, and so on.
@RestController
@RequestMapping("/api/goals/{goalId}/check-ins")
public class CheckInController {

    // It needs both repositories: goals to check the goal exists,
    // check-ins to save and load. Spring passes them in, like in GoalController.
    private final GoalRepository goals;
    private final CheckInRepository checkIns;

    public CheckInController(GoalRepository goals, CheckInRepository checkIns) {
        this.goals = goals;
        this.checkIns = checkIns;
    }

    // GET → one goal's check-ins, newest week first. 404 if there's no such goal.
    @GetMapping
    public List<CheckIn> list(@PathVariable Long goalId) {
        return checkIns.findByGoalOrderByWeekOfDesc(findGoal(goalId));
    }

    // POST → check in. Status 201, or 400 / 404 / 409 if something is wrong.
    // @ResponseStatus sets the code for when it works: 201 Created.
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CheckIn create(@PathVariable Long goalId, @Valid @RequestBody NewCheckIn request) {
        // 1. Make sure the goal exists (404 if not).
        Goal goal = findGoal(goalId);

        // 2. Which day is this check-in for? The date they sent, or today if they sent none.
        LocalDate day = request.date() != null ? request.date() : LocalDate.now();

        // 3. Turn that day into its week's Monday. A Wednesday becomes the
        //    Monday before it; a Monday stays as it is.
        //    TemporalAdjusters comes with Java: ready-made ways to move a date
        //    to a nearby one. previousOrSame(MONDAY) is "the most recent Monday,
        //    or this day if it already is one". with(...) applies it and hands
        //    back a new date, so we don't do the calendar math ourselves.
        LocalDate weekOf = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

        // 4. Already checked in for that week? Answer 409 Conflict.
        if (checkIns.existsByGoalAndWeekOf(goal, weekOf)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already checked in for the week of " + weekOf);
        }

        // 5. Save it, and send back the stored check-in.
        return checkIns.save(new CheckIn(goal, weekOf, request.onTrack(), request.note()));
    }

    // Used by both methods: load the goal, or answer 404 with the same
    // message GoalController uses.
    private Goal findGoal(Long goalId) {
        return goals.findById(goalId).orElseThrow(() -> GoalController.notFound(goalId));
    }
}
```

That file has two methods, one for each row of the table at the top of this step: `list` answers the `GET`, and `create` answers the `POST`. The comments in `create` are numbered 1 to 5, so you can follow it top to bottom.

One thing in there is new: **409 Conflict**, a status code we haven't used before. It means "your request is fine, but it clashes with what's already here."

**Why does `create` check for an existing check-in, when the table already has the `@UniqueConstraint`?** It's the same idea as the title and why limits in step 3. The check in code gives a clear message the frontend can show. The constraint on the table is the backstop that holds even if two requests arrive at the very same moment and both get past the check.

## 9. TRY IT

**Why:** same as yesterday. Nothing is finished until we've watched it work, and watched it say no.

Stop the app and start it again. Near the end of the startup lines you should still see `Started GoalTrackerApplication`, and a new `data` folder appears in the project.

Yesterday's goals were only in memory, so add one first, then check in:

```bash
# add a goal
curl -X POST localhost:8080/api/goals -H "Content-Type: application/json" -d '{"title":"Run a half marathon","why":"Prove I can finish hard things"}'

# check in for this week
curl -X POST localhost:8080/api/goals/1/check-ins -H "Content-Type: application/json" -d '{"onTrack":true,"note":"Ran 3x this week"}'

# see goal 1's check-ins
curl localhost:8080/api/goals/1/check-ins
```

The check-in comes back looking like this, with your own dates:

```json
{"id":1,"goalId":1,"weekOf":"2026-12-07","onTrack":true,"note":"Ran 3x this week","createdAt":"2026-12-08T15:04:05.123456Z"}
```

Two things to notice. `weekOf` is a Monday, whatever day you ran it. And there's `"goalId": 1` where the whole goal would have been: that's `@JsonIgnore` and `getGoalId()` from step 5.

Now the edge cases from the spec:

```bash
# check in again for the same week
curl -X POST localhost:8080/api/goals/1/check-ins -H "Content-Type: application/json" -d '{"onTrack":true}'

# a date in the future
curl -X POST localhost:8080/api/goals/1/check-ins -H "Content-Type: application/json" -d '{"onTrack":true,"date":"2030-01-01"}'

# forget onTrack
curl -X POST localhost:8080/api/goals/1/check-ins -H "Content-Type: application/json" -d '{"note":"oops"}'
```

- Check in twice in one week → **409 Conflict**, with `Already checked in for the week of ...`
- A date in the future → **400**, with `you can't check in for a future week`
- Forget `onTrack` → **400**, with `say whether you're on track (true or false)`

The two 400s come back in the same shape as yesterday's empty title, with the field name under `errors`. We didn't write any new code for that: `ValidationErrors` from Day 7 handles every controller.

## 10. SEE YOUR TABLES

**Why:** so far you've only seen the data as JSON, after our code has shaped it. It's worth seeing it once the way the database sees it: as rows in the two tables from the diagram.

Open [http://localhost:8080/h2-console](http://localhost:8080/h2-console). Set **JDBC URL** to `jdbc:h2:file:./data/goals`. **Delete the `sa` from User Name so the box is empty**, and leave Password empty too. Click **Connect**. On the left are `GOAL` and `CHECK_IN`: the tables JPA created from our two classes. Now run:

```sql
SELECT * FROM GOAL;
SELECT * FROM CHECK_IN;
```

That's SQL, the language from step 1. `SELECT * FROM GOAL` means "show me every column of every row in the GOAL table." This is what JPA has been writing for us all day.

Look at the `GOAL_ID` column in `CHECK_IN`. It holds a `1`, and that number is the entire connection between the check-in and its goal: the foreign key from the diagram, as real data.

**Now restart the app** and list your goals:

```bash
curl localhost:8080/api/goals
```

They're still there. 🎉 Yesterday's catch is fixed.

## IF IT DOESN'T WORK

- **Red squiggles that won't go away:** check all seven files are in, each in the folder its first line names. Then command palette (**Cmd/Ctrl+Shift+P**) → **Java: Reload Projects**.
- **Red squiggles under `@Entity` or `JpaRepository`:** the database libraries haven't downloaded. Check step 1 is saved inside `<dependencies>`, then reload projects as above.
- **The app stops with an error about `application.yaml`:** it's almost always indentation. Compare yours to step 2, space by space.
- **The app stops with `No property ... found for type`:** a repository method name has a typo. The error names the word Spring couldn't match to a field.
- **The H2 console says `Wrong user name or password`:** the User Name box still says `sa`. Empty it. Our settings file never gave the database a user name, so it was created with a blank one.
- **The H2 console says the database isn't found:** the JDBC URL has to be exactly `jdbc:h2:file:./data/goals`. The box starts with a different one filled in.

## ✅ CHECKPOINT

- [ ] Add a goal, restart the app, it's still there
- [ ] Check in once → **201**. Check in again → **409**
- [ ] See both tables in the H2 console
- [ ] `/data/` is in `.gitignore`

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow we move these same tables to a real cloud database.
