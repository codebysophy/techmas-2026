# Testing with JUnit

> **In one sentence:** a **test** is code that checks your code, so when you change something next month, you find out in 2 seconds whether you broke it, instead of from a user.

## WHY BOTHER?

Yesterday you checked the streak by hand with `curl`. That works once. But every time you change anything, you'd have to re-check *everything* by hand. Tests do that for you, every time, in seconds.

And remember the Day 2 spec line for AI: *"🧪 check: done = tests pass."* Tests are how you know AI-written code actually works.

**JUnit** is the tool almost every Java project uses to write and run tests. You write small methods that each check one thing. JUnit runs them all and reports which passed and which failed.

## THE SHAPE OF EVERY TEST

**Arrange → Act → Assert.** Set it up, run it, check the answer.

```java
@Test
@DisplayName("haven't checked in yet this week → the streak isn't broken")
void thisWeekNotDoneYet() {
    // Arrange: checked in last week and the week before, not this week
    var weeks = weeks(1, 2);

    // Act
    Progress p = StreakCalculator.calculate(weeks, TODAY);

    // Assert
    assertThat(p.currentStreak()).isEqualTo(2);
    assertThat(p.checkedInThisWeek()).isFalse();
}
```

Reading it from the top:

- `@Test` tells JUnit "this method is a test, run it." Without it, the method is ignored.
- `@DisplayName` is the sentence shown in the results. Write it as the rule being checked, so the list of passing tests reads like the spec.
- **Arrange** builds the situation. `weeks(1, 2)` is a small helper you'll see below. It means "check-ins 1 week ago and 2 weeks ago."
- **Act** calls the one thing being tested.
- **Assert** says what the answer must be. `assertThat(...).isEqualTo(2)` is an **assertion**: if the streak is 2, nothing happens and the test passes. If it's anything else, the test fails and tells you what it got.

**Turn the spec into tests.** Each rule and edge case becomes one test:

| Spec says | Test |
|---|---|
| No check-ins → zeros | `noCheckIns` |
| This week not done yet → streak not broken | `thisWeekNotDoneYet` |
| Missed last week → streak resets | `missedLastWeek` |
| Longest streak survives a gap | `longestStreakSurvivesAGap` |
| Empty title → 400 that says why | `emptyTitle` |
| Check in twice in a week → 409 | `doubleCheckIn` |

## WHAT WE'RE BUILDING TODAY

Four steps:

1. **Give tests their own database**, so they never touch your real goals
2. **Write the tests**: one file for the streak rule, one for the API
3. **Run them** and read the result
4. **Break the code on purpose**, to watch a test catch it

There's nothing to add to `pom.xml` today. The test libraries came with the project on Day 6, along with one starter test that's been sitting in `src/test` ever since.

## 1. GIVE TESTS THEIR OWN DATABASE

Some of today's tests create goals and check-ins. If they ran against the database you've been using, you'd find test goals mixed in with your own, and a test that deletes things could delete yours. Tests should never touch real data.

There's a second reason: a test has to start from a known state. "Add a goal, expect 1 goal" only works if the database was empty to begin with.

In the file explorer, right-click `src/test` → **New Folder** → `resources`. Then right-click `resources` → **New File** → `application.yaml`, and paste:

```yaml
spring:
  datasource:
    url: jdbc:h2:mem:test;DB_CLOSE_DELAY=-1
```

This is a second settings file with the same name as the main one. Anything under `src/test` is only used while tests run, and there this file takes the main one's place. Your normal app never sees it.

Compare the URL with Day 8's `jdbc:h2:file:./data/goals`. `file` has become `mem`, which means **in memory**: a fresh, empty database every time the tests run, gone when they finish. That was the catch on Day 7, when losing everything on restart was a problem. For tests it's exactly what we want. (`DB_CLOSE_DELAY=-1` keeps that database alive until the tests are done.)

## 2. WRITE THE TESTS

We have two different kinds of things to check, the rule and the API, and each gets the kind of test that suits it.

Tests live in `src/test/java`, in the same folders as the code they check. So the test for `progress/StreakCalculator.java` goes in a `progress` folder under `src/test/java`. That keeps tests easy to find, and out of the finished app: nothing under `src/test` is shipped.

### Unit tests: the streak rule

**Unit tests** check one class on its own. No Spring, no database. They run in milliseconds, so you can have hundreds of them.

Open `src/test/java/com/techmas/goal_tracker`, right-click `goal_tracker` → **New Folder** → `progress`. Then right-click `progress` → **New File** → `StreakCalculatorTest.java`, and paste:

```java
package com.techmas.goal_tracker.progress;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

// Unit tests. No Spring, no database: just call the method and check the answer.
// Each test is Arrange (set up) → Act (call it) → Assert (check it).
class StreakCalculatorTest {

    // A fixed "today" (Thursday Dec 10, 2026), so these tests pass on any day you run them.
    static final LocalDate TODAY = LocalDate.of(2026, 12, 10);
    static final LocalDate THIS_WEEK = LocalDate.of(2026, 12, 7); // its Monday

    @Test
    @DisplayName("no check-ins → everything is zero")
    void noCheckIns() {
        // Map.of() is an empty Map: a goal nobody has checked in on yet.
        Progress p = StreakCalculator.calculate(Map.of(), TODAY);

        assertThat(p.currentStreak()).isZero();
        assertThat(p.longestStreak()).isZero();
        assertThat(p.onTrackPercent()).isZero();   // and no divide-by-zero error
    }

    @Test
    @DisplayName("3 weeks in a row, including this week → streak of 3")
    void threeWeeksInARow() {
        // weeks(0, 1, 2): this week, last week, and the week before.
        Progress p = StreakCalculator.calculate(weeks(0, 1, 2), TODAY);

        assertThat(p.currentStreak()).isEqualTo(3);
        assertThat(p.checkedInThisWeek()).isTrue();
    }

    @Test
    @DisplayName("haven't checked in yet this week → the streak isn't broken")
    void thisWeekNotDoneYet() {
        // No 0 in the list: nothing for this week yet.
        Progress p = StreakCalculator.calculate(weeks(1, 2), TODAY);

        assertThat(p.currentStreak()).isEqualTo(2);
        assertThat(p.checkedInThisWeek()).isFalse();
    }

    @Test
    @DisplayName("missed last week → streak resets to 0")
    void missedLastWeek() {
        // Nothing this week (0) or last week (1): the chain is broken.
        Progress p = StreakCalculator.calculate(weeks(2, 3, 4), TODAY);

        assertThat(p.currentStreak()).isZero();
        assertThat(p.longestStreak()).isEqualTo(3);   // the old run still counts here
    }

    @Test
    @DisplayName("a gap splits the streak; longest remembers the best run")
    void longestStreakSurvivesAGap() {
        // Two runs with a gap between them: weeks 0–1 (2 long) and weeks 5–8 (4 long).
        Progress p = StreakCalculator.calculate(weeks(0, 1, 5, 6, 7, 8), TODAY);

        assertThat(p.currentStreak()).isEqualTo(2);
        assertThat(p.longestStreak()).isEqualTo(4);
    }

    @Test
    @DisplayName("on-track percent counts only weeks marked on track")
    void onTrackPercent() {
        // Three weeks, all on track... then change last week to "not on track".
        Map<LocalDate, Boolean> weeks = new HashMap<>(weeks(0, 1, 2));
        weeks.put(THIS_WEEK.minusWeeks(1), false);

        Progress p = StreakCalculator.calculate(weeks, TODAY);

        assertThat(p.weeksOnTrack()).isEqualTo(2);
        assertThat(p.onTrackPercent()).isEqualTo(67); // 2 of 3, rounded
    }

    @Test
    @DisplayName("any day of the week maps to that week's Monday")
    void mondayOf() {
        assertThat(StreakCalculator.mondayOf(LocalDate.of(2026, 12, 13))).isEqualTo(THIS_WEEK); // Sunday
        assertThat(StreakCalculator.mondayOf(THIS_WEEK)).isEqualTo(THIS_WEEK);                  // Monday itself
    }

    /** Check-ins (all on track) for the given number of weeks ago. 0 = this week. */
    // "int..." means: accept any number of ints, like weeks(1, 2) or weeks(0, 1, 5, 6).
    // This is a helper, not a test: it has no @Test, so JUnit doesn't run it.
    private static Map<LocalDate, Boolean> weeks(int... weeksAgo) {
        Map<LocalDate, Boolean> result = new HashMap<>();
        for (int w : weeksAgo) result.put(THIS_WEEK.minusWeeks(w), true);
        return result;
    }
}
```

A few things that make this file work:

- **The `weeks(...)` helper** at the bottom. Without it, every test would start with five lines of building a `Map` of dates, and you'd lose the point of the test in the setup. With it, `weeks(2, 3, 4)` says everything: check-ins 2, 3 and 4 weeks ago, nothing since. Good tests are easy to *read*, because the next person needs to see at a glance what situation is being checked.
- **`TODAY` and `THIS_WEEK`** are fixed dates. Every test counts from them, so the results never depend on the real calendar.
- **`assertThat`** comes from a library called **AssertJ**. It's built so a check reads like a sentence: assert that the current streak is equal to 3.
- **One situation per test.** When a test fails, its name alone should tell you which rule broke.

Look at `thisWeekNotDoneYet` and `missedLastWeek` side by side. They are the two lines of yesterday's rule: one says the streak survives an unfinished week, the other says it doesn't survive a missed one.

### API tests: the whole app

**Why a second kind?** The unit tests prove the calculator is right. They say nothing about whether the address is correct, the JSON has the right names, validation is switched on, or the database accepts what we save. **API tests** start the whole app and send it real requests, so they check that all the pieces work *together*. They're slower, since Spring has to start, so we write fewer of them: one for each important path through the app.

Next to the `progress` folder you just made, right-click `goal_tracker` → **New Folder** → `goal`. Then right-click `goal` → **New File** → `GoalApiTest.java`, and paste:

```java
package com.techmas.goal_tracker.goal;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// API tests. These start the whole app (with an in-memory database)
// and send real HTTP requests to it, without opening a port.

// @SpringBootTest:        start the whole app before running these tests.
// @AutoConfigureMockMvc:  set up MockMvc, the tool that sends the requests.
// @Transactional:         undo each test's database changes when it finishes,
//                         so tests can't affect each other.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class GoalApiTest {

    // MockMvc plays the part curl played: it sends a request and lets us
    // check the answer. @Autowired asks Spring to hand it to us.
    @Autowired
    MockMvc mvc;

    @Test
    @DisplayName("POST a goal → 201, and it has an id")
    void createGoal() throws Exception {
        // Act: the same request as the first curl on Day 7.
        // The text between the triple quotes is the JSON we send.
        mvc.perform(post("/api/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "title": "Run a half marathon" }
                                """))
                // Assert: each andExpect checks one thing about the answer.
                .andExpect(status().isCreated())                                         // 201
                .andExpect(header().string("Location", containsString("/api/goals/")))   // where it lives
                .andExpect(jsonPath("$.id").isNumber())                                  // it got an id
                .andExpect(jsonPath("$.title").value("Run a half marathon"));
    }

    @Test
    @DisplayName("empty title → 400 that says why")
    void emptyTitle() throws Exception {
        // A title of only spaces: @NotBlank should refuse it.
        mvc.perform(post("/api/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "title": "   " }
                                """))
                .andExpect(status().isBadRequest())                                      // 400
                // The message from NewGoal, delivered by ValidationErrors.
                .andExpect(jsonPath("$.errors.title").value("title can't be empty"));
    }

    @Test
    @DisplayName("a goal that doesn't exist → 404")
    void missingGoal() throws Exception {
        mvc.perform(get("/api/goals/999999"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("checking in twice in one week → 409")
    void doubleCheckIn() throws Exception {
        // Arrange: create a goal, and keep the address it was given
        // (something like /api/goals/1) from the Location header.
        String location = mvc.perform(post("/api/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "title": "Read 12 books" }
                                """))
                .andReturn().getResponse().getHeader("Location");

        String checkIn = """
                { "onTrack": true }
                """;

        // The first check-in this week works: 201.
        mvc.perform(post(location + "/check-ins").contentType(MediaType.APPLICATION_JSON).content(checkIn))
                .andExpect(status().isCreated());

        // The second one, same goal, same week: 409 Conflict.
        mvc.perform(post(location + "/check-ins").contentType(MediaType.APPLICATION_JSON).content(checkIn))
                .andExpect(status().isConflict());

        // And progress counts exactly one check-in, not two.
        mvc.perform(get(location + "/progress"))
                .andExpect(jsonPath("$.currentStreak").value(1))
                .andExpect(jsonPath("$.checkedInThisWeek").value(true));
    }
}
```

It's the same Arrange → Act → Assert shape, with different tools:

- **`mvc.perform(...)`** sends a request. `post("/api/goals")` and `get(...)` pick the method and address, `.contentType(...)` is the `-H "Content-Type: application/json"` from our curl commands, and `.content(...)` is the `-d`. These tests are your curl commands from Days 7 to 10, written down so the computer can repeat them.
- **`"""`** starts and ends a **text block**: a piece of text that can span several lines and contain quote marks without any escaping. It's ideal for JSON.
- **`.andExpect(...)`** is the assertion. `status().isCreated()` checks for 201, `isBadRequest()` for 400, `isNotFound()` for 404, `isConflict()` for 409.
- **`jsonPath("$.errors.title")`** picks one value out of the JSON answer. `$` is the whole answer, and each `.name` steps one level in. So this reads "the `title` inside `errors`."
- **`throws Exception`** on each method is Java asking us to admit that sending a request could go wrong. If it does, the test fails, which is what we'd want.

**What `@Transactional` does here.** On Day 8 it made two deletes all-or-nothing. In a test, Spring uses the same idea differently: it wraps each test in a transaction and undoes it at the end. So the goal `createGoal` makes is gone before `doubleCheckIn` starts. Tests that can't see each other's leftovers can run in any order and always give the same result.

**`doubleCheckIn` crosses the whole app.** One test goes through the goal controller, the check-in controller, both repositories, the database's rules, and the streak calculator. If any link in that chain breaks, this test goes red.

## 3. RUN THEM

A test only helps when it's run. One command runs every test in the project.

In a terminal inside the project folder:

```bash
./mvnw test
```

(Windows: `.\mvnw test`)

It takes a little while the first time. You'll see a few `WARNING` lines about Mockito and a "Java agent" scroll past. They're harmless. At the end, look for:

```
Tests run: 12, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

That's 7 streak tests, 4 API tests, and the starter test that came with the project.

That line counts what happened to each test:

- **Failures:** the test ran, but the answer was wrong. For example, it expected a streak of 2 and got 0.
- **Errors:** the test couldn't finish at all. Something crashed before it got to check the answer.
- **Skipped:** tests that were switched off. You'll have none.

You want `0` for failures and errors. If every test passes, Maven prints `BUILD SUCCESS`; if any fails, it prints `BUILD FAILURE`.

**Prefer clicking?** In VS Code, open the Testing view (the flask icon 🧪 in the sidebar) and press ▶ **Run Tests**. Each test shows up with a green tick under its `@DisplayName`, so the list reads like the spec. *(IntelliJ: right-click the `test` folder → **Run 'All Tests'**.)*

## 4. NOW BREAK IT ON PURPOSE

Green ticks only mean something if the tests *can* go red. A test with a mistake in it, or one that checks the wrong thing, passes forever and protects nothing. The only way to know a test works is to watch it fail when the code is wrong.

In `StreakCalculator`, change:

```java
LocalDate week = checkedInThisWeek ? thisWeek : thisWeek.minusWeeks(1);
```

to

```java
LocalDate week = thisWeek;
```

That deletes the second line of the rule: now the count always starts from this week, checked in or not. Run the tests. `thisWeekNotDoneYet` goes **red**:

```
StreakCalculatorTest.thisWeekNotDoneYet:47
expected: 2
 but was: 0
```

It tells you which rule broke (the test's name), what the answer should have been, and what the code gave instead. That's the Monday-morning bug from yesterday, caught in 2 seconds, without starting the app or opening a terminal for curl.

Notice the other tests stay green. The bug only shows when this week has no check-in yet, which is exactly the case you'd forget to try by hand.

Put the line back and run the tests again: green.

**A test you've never seen fail might not be testing anything.** Always break it once.

## IF IT DOESN'T WORK

- **Red squiggles in the test files:** check each one is under `src/test/java`, not `src/main/java`, in the folder its first line names. Then command palette (**Cmd/Ctrl+Shift+P**) → **Java: Reload Projects**.
- **`Tests run` shows fewer than 12:** a test file is missing or in the wrong folder. The output lists each test class it ran.
- **The API tests fail with an `ORA-` error or try to reach Oracle:** the `oracle` profile from Day 9 is still switched on in this terminal. Open a new terminal and run the tests there.
- **The API tests fail while starting the app:** check `src/test/resources/application.yaml` exists and its indentation matches step 1.
- **`thisWeekNotDoneYet` is still red after you put the line back:** compare that line in `StreakCalculator` to yesterday's page, character by character.

## ✅ CHECKPOINT

- [ ] `./mvnw test` → 12 tests, 0 failures
- [ ] Your real goals are still there afterwards (`curl localhost:8080/api/goals`)
- [ ] Break the streak rule → a test goes red
- [ ] Fix it → green again

**That's Week 2!** You have a real backend: an API, a cloud database, streak logic, and tests that prove it works. Next week, we add AI. 🎄

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).
