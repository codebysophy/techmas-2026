# Streaks & progress

> **In one sentence:** today the app stops just *storing* check-ins and starts *telling you something* about them: how many weeks in a row you've shown up, and how often you were on track.

## WHAT WE'RE CALCULATING

Everything so far has been storing and fetching: save a goal, list the check-ins. Code that works something out from the data, following rules that come from what the app is *for*, is often called **business logic**. This is the first day we write some.

From one goal's check-ins, we work out:

| Field | Means |
|---|---|
| `currentStreak` | Weeks in a row you've checked in, up to now |
| `longestStreak` | Your best run ever |
| `checkedInThisWeek` | Have you done this week's yet? |
| `weeksOnTrack` / `totalCheckIns` | How many check-ins said "on track" |
| `onTrackPercent` | That as a percentage |

A **streak** is a run of weeks with no gap. Notice it counts weeks you *checked in*, not weeks you were on track. Showing up to say "this week went badly" keeps the streak alive. That's on purpose: the habit we're building is the weekly check-in.

## THE RULE THAT MATTERS

Write the rule in plain English **before** the code. That's what you'd put in the spec:

> Your streak counts back from this week, one week at a time, until a week is missing.
> **But** if you haven't checked in *yet* this week, start from last week. The week isn't over, so the streak isn't broken.

Without that second line, everyone's streak would drop to 0 every Monday morning. 

Here's the rule on real dates. Say today is Thursday, Dec 10, and a goal has these check-ins (each one stored under its week's Monday, like always):

| Week of | Checked in? |
|---|---|
| Dec 7 (this week) | ✅ |
| Nov 30 | ✅ |
| Nov 23 | ✅ |
| Nov 16 | ❌ |
| Nov 9 | ❌ |
| Nov 2 | ✅ |

Count back from this week: Dec 7, Nov 30, Nov 23, then Nov 16 is missing, so stop. `currentStreak` is **3**. The check-in on Nov 2 is on the far side of the gap, so it doesn't count. If the Dec 7 check-in weren't there yet, we'd start from Nov 30 and get 2, not 0.

## WHAT WE'RE BUILDING TODAY

Five steps:

1. **Describe the answer**: the shape of what we send back
2. **Write the calculator**: the code that follows the rule
3. **Add the endpoint**, so the answer has an address
4. **One tidy-up**, so the "which Monday?" rule lives in one place
5. **Try it** with real check-ins

Three new files, and a one-line change to an old one.

## 1. DESCRIBE THE ANSWER

Before we calculate anything, we decide what the answer looks like. It's the same move as `Goal` on Day 7: describe the data first, then write the code that produces it.

Progress gets its own folder. Right-click `goal_tracker` → **New Folder** → `progress`. Then right-click `progress` → **New File** → `Progress.java`, and paste:

```java
package com.techmas.goal_tracker.progress;

// Everything the app says about how a goal is going.
// A record: we build it once, send it back as JSON, and never change it.
public record Progress(
        int currentStreak,          // weeks in a row you've checked in, up to now
        int longestStreak,          // your best run ever
        boolean checkedInThisWeek,  // have you done this week's yet?
        int totalCheckIns,          // how many check-ins there are
        int weeksOnTrack,           // how many of them said "on track"
        int onTrackPercent          // weeksOnTrack / totalCheckIns, as 0–100
) {}
```

One field per row in the table above. It's a `record`, for the same reason `NewGoal` is: it's a snapshot we only read. And there's no `@Entity` here, because `Progress` is not a table. We don't store it anywhere. We work it out fresh from the check-ins every time someone asks, so it can never be out of date.

## 2. WRITE THE CALCULATOR

This is the rule from the top of the page, as code. It gets a class of its own, and that class does nothing but the math: check-ins go in, a `Progress` comes out. It doesn't touch the database and doesn't know the web exists. Code like that is called **pure**, and it's the easiest kind to test, which is tomorrow's whole lesson.

Right-click `progress` → **New File** → `StreakCalculator.java`, and paste:

```java
package com.techmas.goal_tracker.progress;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.Map;
import java.util.TreeMap;

// Pure logic. No database, no web, just data in → answer out.
// That's what makes it easy to test on Day 11.

// "final" and the private constructor below say: this class is a toolbox.
// Nobody makes one with "new". We call its methods directly:
// StreakCalculator.calculate(...).
public final class StreakCalculator {

    private StreakCalculator() {}

    /**
     * @param weeks  each week checked in (its Monday) → whether you were on track
     * @param today  passed in, not LocalDate.now(), so tests can pick any day
     */
    public static Progress calculate(Map<LocalDate, Boolean> weeks, LocalDate today) {
        // A TreeMap is a Map that keeps its keys in order: here, oldest week first.
        var sorted = new TreeMap<>(weeks);

        // The Monday of the week we're in, and whether it has a check-in.
        LocalDate thisWeek = mondayOf(today);
        boolean checkedInThisWeek = sorted.containsKey(thisWeek);

        // CURRENT STREAK
        // A streak isn't broken until the week is over: if you haven't checked in
        // yet this week, start counting from last week.
        LocalDate week = checkedInThisWeek ? thisWeek : thisWeek.minusWeeks(1);
        int current = 0;
        // Walk backwards one week at a time. Stop at the first week with no check-in.
        while (sorted.containsKey(week)) {
            current++;
            week = week.minusWeeks(1);
        }

        // LONGEST STREAK
        // Walk forwards through every week, oldest first.
        // "run" is the length of the streak we're in the middle of.
        int longest = 0, run = 0;
        LocalDate previous = null;
        for (LocalDate w : sorted.keySet()) {
            // Is this week exactly one week after the previous one?
            // Yes → the run grows by 1. No → there was a gap, so a new run starts at 1.
            run = (previous != null && previous.plusWeeks(1).equals(w)) ? run + 1 : 1;
            // Remember the best run we've seen so far.
            longest = Math.max(longest, run);
            previous = w;
        }

        // ON TRACK
        int total = sorted.size();
        // Count the weeks whose value is true.
        int onTrack = (int) sorted.values().stream().filter(Boolean::booleanValue).count();
        // No check-ins → 0%, instead of dividing by zero.
        // 100f makes this decimal math. With whole numbers, 2 / 3 would be 0.
        int percent = total == 0 ? 0 : Math.round(100f * onTrack / total);

        return new Progress(current, longest, checkedInThisWeek, total, onTrack, percent);
    }

    // Any day → the Monday of its week. A Monday stays as it is.
    public static LocalDate mondayOf(LocalDate day) {
        return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}
```

That's the most logic we've written in one place, so here it is piece by piece.

**What goes in.** `calculate` takes two things:

- `weeks`: a `Map` from a Monday to `true` or `false`. One entry per check-in: which week, and whether it was on track. That's all the calculator needs to know about a check-in. It never sees a `CheckIn` object, a goal, or a note.
- `today`: the date to count back from.

**Why is `today` passed in?** The calculator could call `LocalDate.now()` itself. But then its answer would depend on the day you ran it, and you could never check it against a known example. With `today` passed *in*, the same inputs always give the same answer. That one choice is what lets us test "what if today were a Thursday in March?" tomorrow.

**The current streak.** Find the comment "A streak isn't broken until the week is over." The line under it is the second line of the rule: pick the starting week. Then the `while` loop is the first line of the rule: keep stepping back a week for as long as there's a check-in, counting as we go. On the example dates above it visits Dec 7, Nov 30, Nov 23, finds nothing at Nov 16, and stops at 3.

Remember storing every check-in under its week's **Monday** on Day 8? This is the payoff: "the week before" is just `minusWeeks(1)`, and it always lands exactly on another Monday.

**The longest streak.** This one walks the other way, oldest week first, which is why we put the weeks in a `TreeMap` to sort them. It keeps two numbers: `run`, the streak it's currently inside, and `longest`, the best it has seen. Each week either continues the run (it's exactly one week after the previous one) or starts a new run at 1. On the example dates: Nov 2 starts a run of 1. Nov 23 isn't one week after Nov 2, so a new run starts at 1. Nov 30 makes it 2, Dec 7 makes it 3. `longest` ends at 3.

**The percentage.** Count the `true` values, divide by the total, round. Two small guards are hiding in that one line:

- `total == 0 ? 0 : ...`: a new goal has no check-ins, and dividing by zero is an error. So we answer 0 without doing the division.
- `100f`: the `f` makes it a decimal number. In Java, dividing one whole number by another throws away the remainder, so `2 / 3` is `0`. Starting from `100f` makes the whole calculation decimal: 66.67, which `Math.round` turns into 67.

**The toolbox shape.** Both methods are `static`, which means they belong to the class itself, and you call them as `StreakCalculator.calculate(...)` without making an object first. That fits, because the class holds no data of its own. The `private` constructor makes sure nobody writes `new StreakCalculator()` by mistake.

## 3. ADD THE ENDPOINT

The calculator can work out a streak, but nothing calls it yet, and nobody outside the app can ask for one. It needs an endpoint:

| Method | Address | Means |
|---|---|---|
| `GET` | `/api/goals/1/progress` | How is goal 1 going? |

Like check-ins, the address sits inside the goal's address, because progress always belongs to one goal.

Right-click `progress` → **New File** → `ProgressController.java`, and paste:

```java
package com.techmas.goal_tracker.progress;

import com.techmas.goal_tracker.checkin.CheckIn;
import com.techmas.goal_tracker.checkin.CheckInRepository;
import com.techmas.goal_tracker.goal.Goal;
import com.techmas.goal_tracker.goal.GoalController;
import com.techmas.goal_tracker.goal.GoalRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.stream.Collectors;

//   GET /api/goals/{goalId}/progress → streaks and how often you've been on track
@RestController
public class ProgressController {

    // The same two repositories as CheckInController, passed in by Spring.
    private final GoalRepository goals;
    private final CheckInRepository checkIns;

    public ProgressController(GoalRepository goals, CheckInRepository checkIns) {
        this.goals = goals;
        this.checkIns = checkIns;
    }

    // There's only one address in this class, so it's written in full here
    // instead of using @RequestMapping on the class.
    @GetMapping("/api/goals/{goalId}/progress")
    public Progress progress(@PathVariable Long goalId) {
        // 1. Make sure the goal exists (404 if not).
        Goal goal = goals.findById(goalId).orElseThrow(() -> GoalController.notFound(goalId));

        // 2. Load its check-ins and reshape them into what the calculator wants:
        //    a Map from each week's Monday → whether that week was on track.
        var weeks = checkIns.findByGoalOrderByWeekOfDesc(goal).stream()
                .collect(Collectors.toMap(CheckIn::getWeekOf, CheckIn::isOnTrack));

        // 3. Hand them to the calculator, along with today's date.
        //    This is the one place the real "today" comes from.
        return StreakCalculator.calculate(weeks, LocalDate.now());
    }
}
```

The controller has almost no logic of its own, and that's the point. It does the three jobs the calculator refuses to do:

1. **Talk to the database**: find the goal, load its check-ins.
2. **Reshape the data**: `Collectors.toMap(CheckIn::getWeekOf, CheckIn::isOnTrack)` reads as "build a Map, using each check-in's `weekOf` as the key and its `onTrack` as the value." The `::` is a short way to point at a method: `CheckIn::getWeekOf` means "call `getWeekOf` on each one."
3. **Know what day it is**: this is where `LocalDate.now()` lives.

Then it hands everything over. That split is worth copying in your own projects: the controller deals with the outside world, and the rule lives in a small class that doesn't.

Notice we didn't write a new repository method or a new 404. `findByGoalOrderByWeekOfDesc` and `notFound` are both from Day 8.

## 4. ONE TIDY-UP

"A week is named by its Monday" is now written in two places. On Day 8, `CheckInController` worked out the Monday itself, and today `StreakCalculator.mondayOf` does the same thing. If one of them ever changed (say, weeks starting on Sunday) and the other didn't, check-ins would be saved under one day and streaks counted from another, and every streak would be 0. A rule that matters should live in exactly one place.

In `checkin/CheckInController.java`, change this line:

```java
LocalDate weekOf = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
```

to

```java
LocalDate weekOf = StreakCalculator.mondayOf(day);
```

and add this with the other imports at the top:

```java
import com.techmas.goal_tracker.progress.StreakCalculator;
```

Two old imports (`DayOfWeek` and `TemporalAdjusters`) turn grey because nothing uses them now. Delete them or leave them; the app runs either way.

## 5. TRY IT

The rule has two halves and a gap case, and we want to see each of them happen with real data.

Stop the app and start it again, then:

```bash
curl localhost:8080/api/goals/1/progress
```

(No goal 1? `curl localhost:8080/api/goals` shows the ids you have. If you're running without yesterday's `oracle` profile, you're back on H2 with your Day 8 goals. Either one works.)

A brand-new goal answers with zeros everywhere. After a few weeks of check-ins it looks like this:

```json
{
  "currentStreak": 5,
  "longestStreak": 5,
  "checkedInThisWeek": true,
  "totalCheckIns": 5,
  "weeksOnTrack": 4,
  "onTrackPercent": 80
}
```

**Try it with past weeks.** We don't have a few weeks to wait. But check-ins accept an optional `date` (that's what it was for on Day 8), so you can build up a history right now. Any day in a week counts for that week. Run this three times, with a date from last week, the week before, and the week before that:

```bash
curl -X POST localhost:8080/api/goals/1/check-ins -H "Content-Type: application/json" -d '{"onTrack":true,"date":"2026-11-30"}'
```

Ask for `/progress` again: `currentStreak` is 3, or 4 if you've also checked in this week. That "3 without this week" is the second line of the rule at work: this week isn't over, so the streak isn't broken.

Then add one more with a date five weeks back, leaving a gap. `totalCheckIns` goes up, but the streak doesn't grow, because the chain is broken.

Want to see the percentage move? Send one of them with `"onTrack":false`.

## IF IT DOESN'T WORK

- **`404` on `/progress`, but the goal exists:** the app is still running the old code. Stop it and start it again.
- **`409` when adding a past week:** that goal already has a check-in for that week. Pick a date in a different week.
- **`400` when adding a past week:** the date is in the future, or not written as `YYYY-MM-DD` with the quotes around it.
- **`currentStreak` is lower than you expected:** list the check-ins with `curl localhost:8080/api/goals/1/check-ins` and read the `weekOf` values. There's a missing Monday somewhere in the chain.
- **Red squiggle under `StreakCalculator` in `CheckInController`:** the import from step 4 is missing.

## ✅ CHECKPOINT

- [ ] `/progress` shows all zeros for a new goal
- [ ] Add the last 3 weeks in a row → `currentStreak` is 3 (4 if you checked in this week)
- [ ] A check-in before a gap doesn't add to `currentStreak`

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: making sure it *stays* right, with tests.
