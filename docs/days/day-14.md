# Prompting: goal → milestones

> **In one sentence:** today the app turns "run a half marathon" into 12 monthly milestones, and saves them, because we ask the model for **data our code can read**, not a paragraph.

This is user story 2 from Day 2: *"I want AI to break my goal into milestones so that it feels less overwhelming."*

## A GOOD PROMPT IS A SPEC

On Day 2 we learned that a good spec leaves nothing to guess. A prompt is the same: it's a spec for the model. Compare:

**Bad:**

> Make milestones for my goal.

**Good:**

> You are a goal-setting coach. Break this goal into 12 monthly milestones, one for each month of 2027, January to December. Each milestone is one short, concrete thing that can be finished that month.
>
> Goal: Run a half marathon.
>
> Why it matters: I want to prove to myself I can stick with something hard.
>
> Answer in JSON: a list of milestones, each with a `month` (1–12) and a `title`.

The bad one makes the model guess everything: which goal, how many milestones, how big, and in what shape. The good one leaves nothing to guess. It gives the model a role, the goal *and why it matters*, exactly how many milestones, how big each one is, and the exact shape of the answer.

We have three levers to shape the answer:

- **System prompt:** the rules that never change, like "you are a goal-setting coach, milestones are short and concrete".
- **User prompt:** this particular request: this goal, and why it matters.
- **Temperature:** how much randomness the model uses when picking words. Low means steadier, more predictable plans.

## ASK FOR DATA, NOT TEXT

Yesterday, `.content()` gave us a paragraph of text. That's fine for reading, but our code can't save "a paragraph" as 12 milestones.

So today we ask for **structured output**. We describe the answer we want as Java records. Spring AI tells the model to answer in JSON with exactly that shape, then turns the JSON back into those records for us.

Two new records describe the answer:

```java
public record MilestonePlan(List<PlannedMilestone> milestones) {

    public record PlannedMilestone(int month, String title) {}
}
```

- **`PlannedMilestone`** is one milestone: its month (1–12) and what to do.
- **`MilestonePlan`** is the whole answer: the list of 12 milestones. The model answers with one JSON object, `{"milestones": [...]}`, and this is the record that matches it.

Why not just call it `Milestone`? Because in a minute we'll make a `Milestone` table too. A `PlannedMilestone` is what the AI *suggests*; a `Milestone` is what we *save*.

Now let's put the good prompt from the top of the page into code. It splits across our three levers: the coach's rules go in the **system** message, this particular goal goes in the **user** message, and a low **temperature** keeps the plans steady. The "Answer in JSON" part we don't write ourselves: the last line, `.entity(MilestonePlan.class)`, adds it for us.

```java
MilestonePlan plan = ChatClient.create(model).prompt()
        .system(RULES)
        .user(u -> u.text("Goal: {goal}\nWhy it matters: {why}")
                .param("goal", goal.getTitle())
                .param("why", goal.getWhy() != null ? goal.getWhy() : "not given"))
        .options(ChatOptions.builder().temperature(0.2))
        .call()
        .entity(MilestonePlan.class);
```

It's yesterday's chain with four changes:

| Line | What's new |
|---|---|
| `.system(RULES)` | The coach's rules, as a **system message**. Yesterday we only sent a user message |
| `.user(u -> u.text(...).param(...))` | The user message has blanks, `{goal}` and `{why}`, filled in from the goal by the two `.param(...)` lines. A goal's why is optional, so we send "not given" when it's empty |
| `.options(...temperature(0.2))` | Low temperature, for this prompt only |
| `.entity(MilestonePlan.class)` | Instead of `.content()`: ask for JSON and turn it into a `MilestonePlan` |

### Under the hood

So what does `.entity(MilestonePlan.class)` actually add? Spring AI looks at the records and adds this to the end of our prompt:

```
Your response should be in JSON format.
Do not include any explanations, only provide a RFC8259 compliant JSON response following this format without deviation.
Do not include markdown code blocks in your response.
Remove the ```json markdown from the output.
Here is the JSON Schema instance your output must adhere to:
```{
  "$schema" : "https://json-schema.org/draft/2020-12/schema",
  "type" : "object",
  "properties" : {
    "milestones" : {
      "type" : "array",
      "items" : {
        "type" : "object",
        "properties" : {
          "month" : {
            "type" : "integer",
            "format" : "int32"
          },
          "title" : {
            "type" : "string"
          }
        },
        "required" : [ "month", "title" ],
        "additionalProperties" : false
      }
    }
  },
  "required" : [ "milestones" ],
  "additionalProperties" : false
}```
```

The middle part is a **JSON Schema**: a description of our two records, written in JSON. `"type": "integer"` is our `int month`, `"type": "string"` is our `String title`. Spring AI wrote all of that from the records, so we never have to.

## WHAT WE'RE BUILDING TODAY

1. A **`Milestone`** table: which goal, which month, the title, done or not
2. A **`MilestonePlanner`** that asks the model and checks the answer
3. **`POST /api/goals/{id}/milestones`** → plan and save, `201`
4. **`GET /api/goals/{id}/milestones`** → list them
5. A **test** with a fake model, so tests never call OCI

Everything for milestones goes in a new `milestone` package, next to `goal` and `checkin`.

## 1. THE MILESTONE TABLE

Until today the app stored two things: goals and check-ins. Milestones are a third, so it's Day 8 again: we model new data. What is a milestone, and how does it connect to a goal?

A milestone has:

- **`goal`:** the goal it belongs to. Many milestones belong to one goal, just like check-ins
- **`month`:** 1 to 12
- **`title`:** what to do that month, up to 200 characters
- **`done`:** ticked off or not. Every milestone starts as not done

And one rule: **one milestone per goal per month.** The database enforces it, the same way check-ins allow one per week.

Create `src/main/java/com/techmas/goal_tracker/milestone/Milestone.java`:

```java
package com.techmas.goal_tracker.milestone;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.techmas.goal_tracker.goal.Goal;
import jakarta.persistence.*;

// A milestone: one step towards a goal, for one month of 2027.
// Many milestones belong to one goal, the same way check-ins do.

// The unique rule: no two rows with the same goal_id AND the same month_number.
// In other words: one milestone per goal per month.
@Entity
@JsonPropertyOrder({"id", "goalId", "month", "title", "done"})
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"goal_id", "month_number"}))
public class Milestone {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // The goal it belongs to. Same as in CheckIn: many milestones, one goal,
    // and left out of the JSON so each milestone doesn't carry a copy of its goal.
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "goal_id")
    private Goal goal;

    // 1 = January ... 12 = December.
    // In Java it's "month", but the column is called month_number:
    // MONTH is a reserved word in the H2 database, so it can't be a column name.
    @Column(name = "month_number", nullable = false)
    private int month;

    // What to do that month, in one short line.
    @Column(nullable = false, length = 200)
    private String title;

    // Ticked off or not. Every milestone starts as not done.
    @Column(nullable = false)
    private boolean done;

    // The empty constructor JPA needs, same as in Goal and CheckIn.
    protected Milestone() {}

    public Milestone(Goal goal, int month, String title) {
        this.goal = goal;
        this.month = month;
        this.title = title;
    }

    public Long getId() { return id; }
    public Goal getGoal() { return goal; }

    // The JSON shows just the goal's id ("goalId": 1) instead of the whole goal.
    public Long getGoalId() { return goal.getId(); }

    public int getMonth() { return month; }
    public String getTitle() { return title; }
    public boolean isDone() { return done; }
}
```

It's built just like `CheckIn`. One new thing: the column is called `month_number`, not `month`. `MONTH` is a reserved word in H2, and the app won't start if you use it as a column name.

Then `src/main/java/com/techmas/goal_tracker/milestone/MilestoneRepository.java`:

```java
package com.techmas.goal_tracker.milestone;

import com.techmas.goal_tracker.goal.Goal;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

// How the app saves and loads milestones.
// Like CheckInRepository, Spring reads each method name and writes the query.
public interface MilestoneRepository extends JpaRepository<Milestone, Long> {

    // "find by goal, order by month, ascending":
    // one goal's milestones, January first.
    List<Milestone> findByGoalOrderByMonthAsc(Goal goal);

    // "exists by goal": true if this goal already has milestones.
    boolean existsByGoal(Goal goal);

    // "delete by goal": remove every milestone that belongs to this goal.
    void deleteByGoal(Goal goal);
}
```

Last, deleting a goal has to delete its milestones too, or the database refuses: they point at the goal. In `src/main/java/com/techmas/goal_tracker/goal/GoalController.java`, add the repository and one line to `delete`:

```java
import com.techmas.goal_tracker.milestone.MilestoneRepository;
```

```java
    private final GoalRepository goals;
    private final CheckInRepository checkIns;
    private final MilestoneRepository milestones;

    public GoalController(GoalRepository goals, CheckInRepository checkIns, MilestoneRepository milestones) {
        this.goals = goals;
        this.checkIns = checkIns;
        this.milestones = milestones;
    }
```

```java
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id) {
        Goal goal = get(id);            // reuses the method above, 404 included
        checkIns.deleteByGoal(goal);    // first the check-ins that point at the goal
        milestones.deleteByGoal(goal);  // and the milestones that point at it
        goals.delete(goal);             // then the goal itself
    }
```

## 2. THE PLANNER

First the two records from earlier, in `src/main/java/com/techmas/goal_tracker/milestone/MilestonePlan.java`:

```java
package com.techmas.goal_tracker.milestone;

import java.util.List;

// The shape of the answer we want from the model:
//   { "milestones": [ { "month": 1, "title": "..." }, ... ] }
//
// MilestonePlan is the whole answer: the list of 12 milestones.
// PlannedMilestone is one of them: a month and what to do.
// (It's not called Milestone because that name is taken by the table.)
public record MilestonePlan(List<PlannedMilestone> milestones) {

    public record PlannedMilestone(int month, String title) {}
}
```

Then the planner itself, `src/main/java/com/techmas/goal_tracker/milestone/MilestonePlanner.java`:

```java
package com.techmas.goal_tracker.milestone;

import com.techmas.goal_tracker.goal.Goal;
import com.techmas.goal_tracker.milestone.MilestonePlan.PlannedMilestone;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.ChatOptions;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

// Asks the model to break a goal into 12 monthly milestones, and checks the answer.
// @Service: a class Spring creates once and passes to whoever needs it,
// like it does with the repositories.
@Service
public class MilestonePlanner {

    // A logger writes lines to the app's output. We use it to record answers we couldn't use.
    private static final Logger log = LoggerFactory.getLogger(MilestonePlanner.class);

    // The rules for the model. They're the same for every goal, so they're the system message.
    private static final String RULES = """
            You are a goal-setting coach.
            Break the goal into exactly 12 milestones, one for each month of 2027, January (1) to December (12).
            Each milestone is one short, concrete thing that can be finished in that month.
            Each title is one line, under 100 characters.
            """;

    // Same as AskController: "a ChatModel, if there is one".
    private final ObjectProvider<ChatModel> chatModel;

    public MilestonePlanner(ObjectProvider<ChatModel> chatModel) {
        this.chatModel = chatModel;
    }

    public List<PlannedMilestone> plan(Goal goal) {
        // 1. No model → AI is switched off: 503.
        ChatModel model = chatModel.getIfAvailable();
        if (model == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "AI is switched off: run with the ai profile");
        }

        // 2. Ask. The user message has two blanks, {goal} and {why},
        //    filled in from this goal by the two param(...) lines.
        //    A goal's "why" is optional, so we send "not given" when it's empty.
        //    Low temperature: steadier, more predictable plans.
        //    entity(...) asks for JSON shaped like MilestonePlan and turns it into one.
        MilestonePlan plan;
        try {
            plan = ChatClient.create(model).prompt()
                    .system(RULES)
                    .user(u -> u.text("Goal: {goal}\nWhy it matters: {why}")
                            .param("goal", goal.getTitle())
                            .param("why", goal.getWhy() != null ? goal.getWhy() : "not given"))
                    .options(ChatOptions.builder().temperature(0.2))
                    .call()
                    .entity(MilestonePlan.class);
        } catch (JacksonException e) {
            // JacksonException: the answer couldn't be read as JSON in our shape.
            // (Other errors, like a bad key, are NOT caught here, so you see the real problem.)
            log.warn("Milestone answer for goal {} wasn't valid JSON: {}", goal.getId(), e.getMessage());
            throw unusable();
        }

        // 3. Never trust the answer blindly: check it before anything gets saved.
        if (!isUsable(plan)) {
            log.warn("Milestone answer for goal {} failed our checks: {}", goal.getId(), plan);
            throw unusable();
        }
        return plan.milestones();
    }

    // Exactly 12 milestones, months 1 to 12 with no repeats, and every title
    // filled in and short enough for the table (200 characters).
    static boolean isUsable(MilestonePlan plan) {
        if (plan == null || plan.milestones() == null || plan.milestones().size() != 12) {
            return false;
        }
        Set<Integer> months = new HashSet<>();
        for (PlannedMilestone m : plan.milestones()) {
            boolean okMonth = m.month() >= 1 && m.month() <= 12 && months.add(m.month());
            boolean okTitle = m.title() != null && !m.title().isBlank() && m.title().strip().length() <= 200;
            if (!okMonth || !okTitle) {
                return false;
            }
        }
        return true;
    }

    // 502 Bad Gateway: "the service we depend on gave us a bad answer".
    private static ResponseStatusException unusable() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "The AI gave an answer we couldn't use. Try again.");
    }
}
```

**Never trust the answer blindly.** The model *usually* follows the format, but not always. So the planner checks the answer in code before anything gets saved:

- exactly 12 milestones
- months 1 to 12, no repeats
- every title filled in, and short enough for the table

Two things can go wrong, and both end the same way, with a `502 Bad Gateway` ("the service we depend on gave us a bad answer") and nothing saved:

| What went wrong | Where it's caught | What the log says |
|---|---|---|
| The answer isn't JSON in our shape | `catch (JacksonException e)` | `...wasn't valid JSON: ...` |
| It's JSON, but fails our checks | `isUsable(plan)` | `...failed our checks: ...` and the whole answer |

Only those two are caught. If something else breaks, like a wrong key, you see the real error instead of a misleading "try again".

## 3. THE ENDPOINTS

`src/main/java/com/techmas/goal_tracker/milestone/MilestoneController.java`:

```java
package com.techmas.goal_tracker.milestone;

import com.techmas.goal_tracker.goal.Goal;
import com.techmas.goal_tracker.goal.GoalController;
import com.techmas.goal_tracker.goal.GoalRepository;
import com.techmas.goal_tracker.milestone.MilestonePlan.PlannedMilestone;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

// The API for milestones.
//   GET  /api/goals/{goalId}/milestones  → this goal's milestones, January first
//   POST /api/goals/{goalId}/milestones  → ask the AI for 12 milestones and save them
@RestController
@RequestMapping("/api/goals/{goalId}/milestones")
public class MilestoneController {

    private final GoalRepository goals;
    private final MilestoneRepository milestones;
    private final MilestonePlanner planner;

    // Spring passes in the two repositories and the planner.
    public MilestoneController(GoalRepository goals, MilestoneRepository milestones, MilestonePlanner planner) {
        this.goals = goals;
        this.milestones = milestones;
        this.planner = planner;
    }

    // GET → one goal's milestones, January first. 404 if there's no such goal.
    @GetMapping
    public List<Milestone> list(@PathVariable Long goalId) {
        return milestones.findByGoalOrderByMonthAsc(findGoal(goalId));
    }

    // POST → plan and save. 201, or 404 / 409 / 503 / 502 if something is wrong.
    // @Transactional: the 12 saves count as one action. All 12 are saved, or none.
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public List<Milestone> create(@PathVariable Long goalId) {
        // 1. Make sure the goal exists (404 if not).
        Goal goal = findGoal(goalId);

        // 2. Already planned? 409 Conflict. We check this BEFORE asking the AI,
        //    so we don't pay for an answer we'd throw away.
        if (milestones.existsByGoal(goal)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This goal already has milestones");
        }

        // 3. Ask the planner (503 if AI is off, 502 if the answer is no good).
        List<PlannedMilestone> plan = planner.plan(goal);

        // 4. Turn each planned milestone into a row, and save all 12.
        List<Milestone> rows = plan.stream()
                .map(p -> new Milestone(goal, p.month(), p.title().strip()))
                .toList();
        milestones.saveAll(rows);

        // 5. Send them back in month order, the same as GET.
        return milestones.findByGoalOrderByMonthAsc(goal);
    }

    // Load the goal, or answer 404 with the same message GoalController uses.
    private Goal findGoal(Long goalId) {
        return goals.findById(goalId).orElseThrow(() -> GoalController.notFound(goalId));
    }
}
```

| Request | Answer |
|---|---|
| `POST` for a goal that doesn't exist | `404` |
| `POST` when the goal already has milestones | `409`, before the AI is even asked |
| `POST` with AI switched off | `503` |
| `POST` and the AI's answer is no good | `502`, nothing saved |
| `POST` and all's well | `201` + the 12 milestones |
| `GET` | the goal's milestones, January first (an empty list if it has none yet) |

`@Transactional` on `create` matters: the 12 saves count as one action, so you can never end up with half a plan.

## 4. TEST IT WITHOUT CALLING OCI

On Day 11 our tests started the whole app. Today's tests do too, but with a **fake model** in place of the real one. It implements `ChatModel`, so `MilestonePlanner` can't tell the difference, and it answers with whatever JSON the test gives it. That makes the tests fast, free, and the same every time.

`src/test/java/com/techmas/goal_tracker/milestone/MilestoneApiTest.java`:

```java
package com.techmas.goal_tracker.milestone;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// Milestone API tests with a FAKE model: it never calls OCI, it just answers
// with whatever JSON the test gives it. Fast, free, and the same every time.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MilestoneApiTest {

    // The fake model. It implements ChatModel, the same type the real one has,
    // so MilestonePlanner can't tell the difference.
    static class FakeChatModel implements ChatModel {
        String answer;   // what the next call answers with

        @Override
        public ChatResponse call(Prompt prompt) {
            return new ChatResponse(List.of(new Generation(new AssistantMessage(answer))));
        }
    }

    // @TestConfiguration: extra beans for these tests only.
    // This one puts our fake model in the app, where the real one would be.
    @TestConfiguration
    static class FakeAi {
        @Bean
        FakeChatModel chatModel() {
            return new FakeChatModel();
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    FakeChatModel fakeModel;

    @Test
    @DisplayName("a good answer → 201, and 12 milestones saved in month order")
    void goodAnswer() throws Exception {
        String goal = createGoal();
        fakeModel.answer = milestonesJson(12);

        mvc.perform(post(goal + "/milestones"))
                .andExpect(status().isCreated())                          // 201
                .andExpect(jsonPath("$.length()").value(12))              // 12 of them
                .andExpect(jsonPath("$[0].month").value(1))               // January first
                .andExpect(jsonPath("$[0].title").value("Step 1"))
                .andExpect(jsonPath("$[0].done").value(false))            // not done yet
                .andExpect(jsonPath("$[11].month").value(12));            // December last

        // And they're really saved: GET finds the same 12.
        mvc.perform(get(goal + "/milestones"))
                .andExpect(jsonPath("$.length()").value(12));
    }

    @Test
    @DisplayName("only 11 milestones → 502, and nothing saved")
    void elevenMilestones() throws Exception {
        String goal = createGoal();
        fakeModel.answer = milestonesJson(11);

        mvc.perform(post(goal + "/milestones"))
                .andExpect(status().isBadGateway());                      // 502

        mvc.perform(get(goal + "/milestones"))
                .andExpect(jsonPath("$.length()").value(0));              // nothing saved
    }

    @Test
    @DisplayName("an answer that isn't JSON → 502")
    void notJson() throws Exception {
        String goal = createGoal();
        fakeModel.answer = "Sure! Here are some milestones for you...";

        mvc.perform(post(goal + "/milestones"))
                .andExpect(status().isBadGateway());                      // 502
    }

    @Test
    @DisplayName("planning the same goal twice → 409")
    void planTwice() throws Exception {
        String goal = createGoal();
        fakeModel.answer = milestonesJson(12);

        mvc.perform(post(goal + "/milestones")).andExpect(status().isCreated());   // 201
        mvc.perform(post(goal + "/milestones")).andExpect(status().isConflict());  // 409
    }

    // Creates a goal and returns its address, like /api/goals/1.
    private String createGoal() throws Exception {
        return mvc.perform(post("/api/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "title": "Run a half marathon", "why": "To prove I can stick with something hard" }
                                """))
                .andReturn().getResponse().getHeader("Location");
    }

    // The JSON a model would send for this many milestones:
    // {"milestones":[{"month":1,"title":"Step 1"}, ... ]}
    private static String milestonesJson(int count) {
        String items = IntStream.rangeClosed(1, count)
                .mapToObj(m -> "{\"month\":" + m + ",\"title\":\"Step " + m + "\"}")
                .collect(Collectors.joining(","));
        return "{\"milestones\":[" + items + "]}";
    }
}
```

```bash
./mvnw test
```

You'll see two `WARN` lines from `MilestonePlanner` while the tests run. That's expected: two of the tests feed it bad answers on purpose.

## 5. TRY IT

Start the app with AI on:

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=oracle,ai
```

Plan milestones for one of your goals. Use its id from `GET /api/goals`; here it's `1`:

```bash
curl -X POST localhost:8080/api/goals/1/milestones
```

Give it time. Planning a whole year usually took us 10–20 seconds, but a few times it took over a minute: on-demand models are sometimes busy. Leave `curl` waiting. You get back `201` and 12 milestones:

```json
[
  {"id":1,"goalId":1,"month":1,"title":"...","done":false},
  {"id":2,"goalId":1,"month":2,"title":"...","done":false},
  ...
  {"id":12,"goalId":1,"month":12,"title":"...","done":false}
]
```

The titles are the model's, so yours will be different. Run the same `curl` again and you get `409`: the goal already has its plan. `GET` shows it any time:

```bash
curl localhost:8080/api/goals/1/milestones
```

Now try two goals that make it harder. Create each one, then plan it:

- something **vague**, like `"Be better"`
- something **silly**, like `"Teach my cat to file my taxes"`

When we tried them, "Be better" got 12 sensible but generic self-help steps: a gratitude journal, a fitness challenge, an online course. And the cat? A confident, perfectly formatted year of cat tax training. Both passed every check, because our checks only look at the **shape** of the answer, not whether it makes sense. The model never said "that goal is too vague" or "cats can't do taxes".

That's a real limit of AI features, and the reason for Day 16: **guardrails**.

## IF IT DOESN'T WORK

- **`503`:** the `ai` profile isn't on.
- **`502`:** the model's answer didn't pass our checks. Run it again. The `WARN` line from `MilestonePlanner` in the app's output shows what came back.
- **It takes a long time:** that's normal. 10–20 seconds is typical, and we saw over two minutes once. The model is writing a whole year, and on-demand models are sometimes busy. If it ends in a `201`, it worked.
- **The app won't start: `Syntax error ... expected "identifier"` on `create table milestone`:** the column is called `month`. It has to be `month_number` (see step 1).
- **`500` when you delete a goal, with `Referential integrity constraint violation` in the output:** the goal still has milestones pointing at it. Add `milestones.deleteByGoal(goal)` to `GoalController.delete` (see step 1).
- **`500` from `POST /milestones`:** OCI itself failed, for example a key problem. The error in the app's output says why, and Day 13's "If it doesn't work" list covers the usual ones.

## ✅ CHECKPOINT

- [ ] `./mvnw test` green, without calling OCI
- [ ] `POST /milestones` → 12 milestones saved for your goal
- [ ] Second `POST` → `409`
- [ ] `GET /milestones` → the same 12, January first

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: searching your check-ins by what they *mean*.
