# Embeddings & vector search

> **In one sentence:** today you can search your check-ins for "tired" and find "Exhausted after work, skipped two runs", because we search by **meaning**, not by matching words.

This is user story 6 from Day 2: *"I want to search my past check-ins so that I can spot patterns."*

## WHY NORMAL SEARCH ISN'T ENOUGH

Say a goal has these check-in notes:

- *Ran three times, felt strong and fast*
- *Exhausted after work, skipped two runs*
- *Knee hurt so I rested all week*
- *Couldn't get out of bed, everything felt like too much*

You want the weeks you were tired. The search we know from SQL looks for the exact letters:

```sql
SELECT note FROM check_in WHERE note LIKE '%tired%';
```

Nothing comes back, because no note contains the word "tired". But two of them are obviously about being tired.

Searching by meaning puts *Exhausted after work...* and *Couldn't get out of bed...* at the top, even though neither one uses the word.

## HOW IT WORKS

### Text in, numbers out

On Day 12 we met the **embedding model**. You send it some text and it sends back a list of numbers, always the same length:

```
"Knee hurt so I rested all week"  →  embedding model  →  [0.049, -0.028, 0.113, ...]
```

That list is called a **vector** (or an **embedding**: the two words mean the same thing). Turning text into its vector is called **embedding** it, like setting a stone into concrete: each piece of text gets set into its own spot. So when this page says "embed the note", it means "send the note to the model and keep the numbers it sends back".

The numbers mean nothing to us one by one. What matters is the rule the model follows: **texts that mean similar things get similar lists.**

### Picture it with only 2 numbers

Pretend the model gave back just 2 numbers per note. The first number is the **x** (how far right) and the second is the **y** (how far up):

```
"Knee hurt so I rested all week"  →  [0.7, 0.2]  →  x = 0.7, y = 0.2
"Exhausted after work..."         →  [0.8, 0.6]  →  x = 0.8, y = 0.6
```

The x and y don't mean anything you could name. There's no "tiredness axis" or "injury axis". The model just places the dots so that similar meanings end up near each other, and only the closeness counts. Every note becomes a dot on a map:

```
          ▲
          │   • "Ran three times, felt strong and fast"
          │
          │
          │                 • "Exhausted after work, skipped two runs"
          │                    • "Couldn't get out of bed..."
          │        • "Knee hurt so I rested all week"
          └──────────────────────────────────────────▶
```

The two tired notes end up close together, and the strong run sits far away from them. Nobody wrote rules like "exhausted means tired, put them together". The model learned it during training, long before we used it. It was shown billions of pairs of text that belong together (a question and its answer, two sentences that say the same thing in different words), and pairs that don't. Each time, its numbers were nudged a tiny bit so the matching pairs landed closer and the unrelated ones further apart. After enough of that, "exhausted", "worn out" and "couldn't get out of bed" end up near each other without anyone labeling them as tiredness.

### Searching means "find the nearest dots"

Now you search for "tired". The search words go through **the same model** and become a dot too:

```
          │                 • "Exhausted after work, skipped two runs"
          │              ★ "tired"
          │                    • "Couldn't get out of bed..."
```

We return the notes closest to the ★ first. Neither one contains the word "tired", and they still come out on top. That's what `LIKE` could never do.

So the whole feature is two steps:

```
save a check-in  →  embed the note   →  store its vector next to it
search "tired"   →  embed "tired"    →  return the notes whose vectors are closest
```

### The three words you'll see in the code

- **Vector:** the list of numbers for one piece of text. On the map it's 2 numbers. Our model, Cohere Embed 4, gives **1024**. That's like a dot with 1024 coordinates instead of an x and a y. You can't draw it, but measuring how close two dots are works the same way: more numbers give the model more room to tell meanings apart.
- **Distance:** how far apart two vectors are. Small distance means similar meaning. We measure it with **cosine** distance, which imagines an arrow from the corner of the map to each dot and compares which way the arrows point.
- **Score:** distance is "smaller is better", which reads backwards. So the API sends back `1 − distance`, where **bigger is better**. A note with 0.6 is a closer match than one with 0.4.

One rule to remember for step 1: we tell the **model** "give me 1024 numbers" and we tell the **database table** "each row holds 1024 numbers". Those two settings live in different places and **must match**, or saving fails.

Oracle Database 23ai stores vectors in a `VECTOR` column and sorts by distance with `VECTOR_DISTANCE`. H2 can't do either, so **search only works with the `oracle` profile**. Without it, the app works exactly as before, and only search is switched off.

## WHAT WE'RE BUILDING TODAY

1. A **vector store** in your Oracle database
2. **`CheckInSearch`**, one class with all the search code
3. **`CheckInController`** changes: embed each note when it's saved, **`GET .../check-ins/search?q=...`**, and **`POST .../check-ins/reindex`** for notes saved before today
4. **`GoalController`** change: deleting a goal deletes its notes' vectors too
5. **Tests** with a fake model and an in-memory store, so tests never call OCI

We don't write the vector table ourselves. **Spring AI's Oracle vector store** creates it, embeds the text for us and runs the search SQL. Each note is stored as a **document**: the note's text, its vector, and a few labels (called **metadata**) saying which goal and check-in it belongs to. The `CheckIn` table doesn't change at all.

## 1. ADD THE VECTOR STORE

Add this to `pom.xml`, inside `<dependencies>`, under the three AI ones from Day 13:

```xml
<!-- Stores and searches vectors in Oracle Database -->
<dependency>
    <groupId>org.springframework.ai</groupId>
    <artifactId>spring-ai-starter-vector-store-oracle</artifactId>
    <version>2.0.1</version>
</dependency>
```

It's `org.springframework.ai`, not `com.oracle.spring.ai`: the vector store is part of Spring AI itself. `2.0.1` matches the `spring-ai-client-chat` we added on Day 13.

### Keep it off by default

Like the models on Day 13, the vector store switches itself **on** as soon as the dependency is there. Without the `ai` profile there's no embedding model for it to use, so the app won't start:

```
Parameter 1 of method vectorStore in ...OracleVectorStoreAutoConfiguration required a bean of type
'org.springframework.ai.embedding.EmbeddingModel' that could not be found.
```

So we switch it off by default. In `src/main/resources/application.yaml`, add `vectorstore` under `ai`:

```yaml
  ai:
    model:
      chat: none
      embedding: none
    vectorstore:
      type: none
```

Make the **same change** in `src/test/resources/application.yaml`. Remember from Day 13: the test yaml replaces the main one, it doesn't add to it.

### Turn it on with both profiles

Search needs **both** profiles: `ai` to make the vectors, `oracle` to store them. Open `src/main/resources/application-ai.yaml`, add `dimensions: 1024` under `embedding`, then add a `---` line at the bottom and the second part below it. The whole file should look like this:

```yaml
spring:
  config:
    import: optional:file:local.properties
  ai:
    model:
      chat: oci-genai
      embedding: oci-genai
    oci:
      genai:
        authentication-type: FILE
        profile: DEFAULT
        region: us-chicago-1
        chat:
          compartment-id: ${OCI_COMPARTMENT_ID}
          model: cohere.command-a-03-2025
          max-tokens: 1000
        embedding:
          compartment-id: ${OCI_COMPARTMENT_ID}
          model: cohere.embed-v4.0
          dimensions: 1024

---
# Search needs BOTH profiles: ai for the embeddings, oracle to store them.
# This part only applies when the oracle profile is on too.
spring:
  config:
    activate:
      on-profile: oracle
  ai:
    vectorstore:
      type: oracle
      oracle:
        table-name: CHECK_IN_VECTORS
        dimensions: 1024
        distance-type: COSINE
        index-type: NONE
        initialize-schema: true
```

`---` starts a second part in the same file. `on-profile: oracle` means "only use this part if the `oracle` profile is on too". Since it's in the `ai` file, it only applies when **both** are on.

| Setting | What it does |
|---|---|
| `embedding.dimensions: 1024` | Ask Cohere for 1024 numbers per text |
| `table-name: CHECK_IN_VECTORS` | The table the store creates and uses |
| `oracle.dimensions: 1024` | The size of the `VECTOR` column. **Must match** `embedding.dimensions` |
| `distance-type: COSINE` | How "close" is measured |
| `index-type: NONE` | No vector index. With a few dozen notes per goal, checking every one is instant. An index only pays off with many thousands of rows |
| `initialize-schema: true` | Create the table on startup if it doesn't exist yet |

| Profiles | Search |
|---|---|
| none | off (`503`) |
| `ai` | off: H2 can't store vectors |
| `oracle` | off: nothing to make vectors |
| `oracle,ai` | **on** |

### Under the hood

On the first start with both profiles, the store runs this in your database:

```sql
create table if not exists CHECK_IN_VECTORS (
    id        varchar2(36) default sys_guid() primary key,
    content   clob not null,
    metadata  json not null,
    embedding vector(1024, FLOAT64) annotations(Distance 'COSINE', IndexType 'NONE')
)
```

`content` is the note, `metadata` holds the labels, and `embedding` is the vector: a column type that only exists since Oracle 23ai.

## 2. THE SEARCH CLASS

All the search code goes in one class. Create `src/main/java/com/techmas/goal_tracker/checkin/CheckInSearch.java`:

```java
package com.techmas.goal_tracker.checkin;

import com.techmas.goal_tracker.goal.Goal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

// Search check-in notes by meaning.
// Every note is stored in the vector store as a Document: the note's text,
// its embedding (the numbers), and a few labels (metadata) saying which check-in it is.
@Service
public class CheckInSearch {

    private static final Logger log = LoggerFactory.getLogger(CheckInSearch.class);

    // How many results a search sends back, at most.
    private static final int TOP_K = 5;

    // Same idea as the ChatModel in AskController: "a VectorStore, IF there is one".
    // There's only one when BOTH the oracle and ai profiles are on.
    private final ObjectProvider<VectorStore> vectorStore;

    public CheckInSearch(ObjectProvider<VectorStore> vectorStore) {
        this.vectorStore = vectorStore;
    }

    // Embed one check-in's note and store it. Does nothing if search is off
    // or the check-in has no note.
    // If OCI fails, we log it and carry on: the check-in itself is already saved.
    public void add(CheckIn checkIn) {
        VectorStore store = vectorStore.getIfAvailable();
        if (store == null || checkIn.getNote() == null || checkIn.getNote().isBlank()) {
            return;
        }
        try {
            store.add(List.of(toDocument(checkIn)));
        } catch (RuntimeException e) {
            log.warn("Couldn't embed check-in {}: {}", checkIn.getId(), e.getMessage());
        }
    }

    // Embed many check-ins at once (for the backfill). Returns how many were stored.
    public int addAll(List<CheckIn> checkIns) {
        List<Document> documents = checkIns.stream()
                .filter(c -> c.getNote() != null && !c.getNote().isBlank())
                .map(CheckInSearch::toDocument)
                .toList();
        if (!documents.isEmpty()) {
            store().add(documents);
        }
        return documents.size();
    }

    // The notes closest in meaning to the query, closest first, for ONE goal only.
    public List<Document> search(Goal goal, String query) {
        return store().similaritySearch(SearchRequest.builder()
                .query(query)
                .topK(TOP_K)
                // Only this goal's notes. Spring AI turns this into a WHERE on the metadata.
                .filterExpression("goalId == " + goal.getId())
                .build());
    }

    // Forget every note of a goal (when the goal is deleted).
    public void removeGoal(Goal goal) {
        VectorStore store = vectorStore.getIfAvailable();
        if (store != null) {
            store.delete("goalId == " + goal.getId());
        }
    }

    // Which check-in a search result is about, read back from its labels.
    // Oracle hands the label back as its own JSON type, not a Java number,
    // so we read it as text ("7") and turn that into a number.
    public static Long checkInId(Document document) {
        return Long.parseLong(document.getMetadata().get("checkInId").toString());
    }

    // The vector store, or 503 if search is switched off.
    private VectorStore store() {
        VectorStore store = vectorStore.getIfAvailable();
        if (store == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Search is switched off: run with the oracle and ai profiles");
        }
        return store;
    }

    // One check-in → one Document: the note, plus labels saying which goal and check-in it is.
    // The ids are stored as int, not Long: Oracle's vector store only keeps text, int,
    // decimals and true/false in its labels, and silently drops anything else.
    private static Document toDocument(CheckIn checkIn) {
        return new Document(documentId(checkIn), checkIn.getNote(), Map.of(
                "goalId", Math.toIntExact(checkIn.getGoalId()),
                "checkInId", Math.toIntExact(checkIn.getId()),
                "weekOf", checkIn.getWeekOf().toString()));
    }

    // The same check-in always gets the same document id. So embedding it twice
    // (say, running the backfill again) replaces the old row instead of adding a copy.
    private static String documentId(CheckIn checkIn) {
        return UUID.nameUUIDFromBytes(("check-in-" + checkIn.getId()).getBytes(StandardCharsets.UTF_8)).toString();
    }
}
```

What each part does:

| Method | What it does |
|---|---|
| `add` | Embeds one note and stores it. If search is off or there's no note, it skips. If OCI fails, it logs a `WARN` and carries on |
| `addAll` | The same for many check-ins at once, for the reindex endpoint in step 3 |
| `search` | Embeds the query and asks for the 5 closest notes **of this goal** |
| `removeGoal` | Deletes a goal's notes from the vector store |
| `checkInId` | Reads back which check-in a result is about |

## 3. UPDATE CHECKINCONTROLLER

Everything in this step is in `src/main/java/com/techmas/goal_tracker/checkin/CheckInController.java`. It uses `CheckInSearch` in three places: when a check-in is saved, for the new search endpoint, and for a reindex endpoint.

### A. Imports, field and constructor

Add these imports with the others at the top:

```java
import org.springframework.ai.document.Document;
```

```java
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
```

Give the controller a `CheckInSearch`: add the `search` field and add it to the constructor (the lines with `search` are new):

```java
    private final GoalRepository goals;
    private final CheckInRepository checkIns;
    private final CheckInSearch search;

    public CheckInController(GoalRepository goals, CheckInRepository checkIns, CheckInSearch search) {
        this.goals = goals;
        this.checkIns = checkIns;
        this.search = search;
    }
```

Each search result is a score plus its check-in. Add a small record for that, below the constructor:

```java
    // One search result: how close it is (1 = same meaning), and the check-in.
    record Match(double score, CheckIn checkIn) {}
```

### B. Embed the note when a check-in is saved

In the `create` method, find the last line. It saves the check-in and sends it straight back:

```java
        // 5. Save it, and send back the stored check-in.
        return checkIns.save(new CheckIn(goal, weekOf, request.onTrack(), request.note()));
    }
```

Replace it with this. It still saves and sends back the check-in, but embeds the note in between:

```java
        // 5. Save it.
        CheckIn saved = checkIns.save(new CheckIn(goal, weekOf, request.onTrack(), request.note()));

        // 6. Embed the note so search can find it. If that fails, the check-in is still saved.
        search.add(saved);

        // 7. Send back the stored check-in.
        return saved;
    }
```

The order matters: **save first, then embed.** If OCI is down, you still get your `201` and the check-in is safe. Only search misses it, and the reindex endpoint (part D) can fix that later.

### C. The search endpoint

Add this below `create`:

```java
    // GET .../search?q=burnt out → up to 5 check-ins, closest in meaning first.
    // 400 if q is empty, 404 if no such goal, 503 if search is switched off.
    @GetMapping("/search")
    public List<Match> search(@PathVariable Long goalId, @RequestParam String q) {
        // 1. An empty query is our mistake to catch: 400.
        if (q.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "q can't be empty");
        }

        // 2. Make sure the goal exists (404 if not).
        Goal goal = findGoal(goalId);

        // 3. Ask the vector store for the closest notes. Each one carries its check-in's id.
        List<Document> documents = search.search(goal, q);

        // 4. Load those check-ins from the database, in one go, by id.
        List<Long> ids = documents.stream().map(CheckInSearch::checkInId).toList();
        Map<Long, CheckIn> byId = checkIns.findAllById(ids).stream()
                .collect(Collectors.toMap(CheckIn::getId, Function.identity()));

        // 5. Pair each check-in with its score, keeping the closest-first order.
        //    Skip any check-in that no longer exists.
        return documents.stream()
                .filter(d -> byId.containsKey(CheckInSearch.checkInId(d)))
                .map(d -> new Match(
                        Math.round(d.getScore() * 100) / 100.0,     // 0.7134... → 0.71
                        byId.get(CheckInSearch.checkInId(d))))
                .toList();
    }
```

Why load the check-ins from the database (comment 4), when the vector store already has the note? Because the **check-in table is the source of truth**. The vector store only holds what we need for searching. This way the answer has every field of the check-in, `onTrack` and `createdAt` included, exactly as `GET /check-ins` shows them.

| Request | Answer |
|---|---|
| `q` is empty | `400` |
| goal doesn't exist | `404` |
| search switched off (not `oracle,ai`) | `503` |
| all's well | `200` + up to 5 matches, closest first |

### D. The reindex endpoint

Check-ins you saved before today were never embedded, so search can't find them. This endpoint fixes that. Add it below `search`:

```java
    // POST .../reindex → embed every note this goal already has. Safe to run twice.
    @PostMapping("/reindex")
    public Map<String, Integer> reindex(@PathVariable Long goalId) {
        Goal goal = findGoal(goalId);
        int count = search.addAll(checkIns.findByGoalOrderByWeekOfDesc(goal));
        return Map.of("indexed", count);
    }
```

**What it does:** it takes every check-in this goal already has and embeds its note, the same as `create` now does for new ones.

**What you get back:** the number of notes it embedded, like `{"indexed":5}`. Check-ins with no note are skipped, since there's nothing to search, so the number can be smaller than your check-in count.

**Running it twice is safe.** Each check-in always gets the same row id in the vector table (that's what `documentId` in `CheckInSearch` is for). So the second run overwrites the rows from the first run instead of adding copies. You still have one row per note.

**Why you call it yourself instead of it running automatically:** you only need it once per goal, for the notes saved before today. After that, `create` embeds every new note as it's saved. If we ran it every time the app starts, it would send every note to OCI again on every restart, which is slow and costs money, just to get the same numbers back.

### E. Update the comments

Update the comment at the top of the class:

```java
// The API for check-ins.
//   GET  /api/goals/{goalId}/check-ins  → this goal's check-ins, newest first
//   POST /api/goals/{goalId}/check-ins  → check in for this week (409 if you already did)
//   GET  /api/goals/{goalId}/check-ins/search?q=...  → check-ins whose notes are closest in meaning
//   POST /api/goals/{goalId}/check-ins/reindex       → embed every note this goal already has
```

And the one above `findGoal`, since more than two methods use it now: `// Used by every method: load the goal, ...`

## 4. UPDATE GOALCONTROLLER

A goal's notes in the vector store should go when the goal goes. All three changes are in `src/main/java/com/techmas/goal_tracker/goal/GoalController.java`.

**1. Add this import** with the others at the top:

```java
import com.techmas.goal_tracker.checkin.CheckInSearch;
```

**2. Give the controller a `CheckInSearch`.** Add the `search` field, and add it to the constructor too (the lines with `search` are new):

```java
    private final GoalRepository goals;
    private final CheckInRepository checkIns;
    private final MilestoneRepository milestones;
    private final CheckInSearch search;

    public GoalController(GoalRepository goals, CheckInRepository checkIns, MilestoneRepository milestones,
                          CheckInSearch search) {
        this.goals = goals;
        this.checkIns = checkIns;
        this.milestones = milestones;
        this.search = search;
    }
```

**3. In the `delete` method, add the `search.removeGoal(goal)` line** before `goals.delete(goal)`:

```java
        Goal goal = get(id);            // reuses the method above, 404 included
        checkIns.deleteByGoal(goal);    // first the check-ins that point at the goal
        milestones.deleteByGoal(goal);  // and the milestones that point at it
        search.removeGoal(goal);        // and its notes in the vector store
        goals.delete(goal);             // then the goal itself
```

Without the profiles on, `removeGoal` does nothing, so deleting a goal works the same as before.

## 5. TEST IT WITHOUT CALLING OCI

Like Day 14, the tests swap in fakes. This time we need two:

- A **fake embedding model.** Instead of 1024 numbers, it gives 2: *how tired does this sound* and *how good does this sound*. It only knows three words, but that's enough to test our plumbing.
- **`SimpleVectorStore`** in place of Oracle. It comes with Spring AI and keeps vectors in memory. It's a `VectorStore` too, so `CheckInSearch` can't tell the difference.

There's no `checkin` folder in the tests yet, so create one: `src/test/java/com/techmas/goal_tracker/checkin/`. Then add `CheckInSearchApiTest.java` in it:

```java
package com.techmas.goal_tracker.checkin;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.Embedding;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.embedding.EmbeddingRequest;
import org.springframework.ai.embedding.EmbeddingResponse;
import org.springframework.ai.vectorstore.SimpleVectorStore;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// Search tests with a FAKE embedding model and an in-memory vector store.
// Nothing here calls OCI or needs Oracle: fast, free, and the same every time.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CheckInSearchApiTest {

    // The fake model turns text into 2 numbers instead of 1024:
    //   [how tired it sounds, how good it sounds]
    // It only knows a few words, but that's enough to test the plumbing.
    static class FakeEmbeddingModel implements EmbeddingModel {

        @Override
        public EmbeddingResponse call(EmbeddingRequest request) {
            List<Embedding> embeddings = new ArrayList<>();
            for (String text : request.getInstructions()) {
                embeddings.add(new Embedding(vector(text), embeddings.size()));
            }
            return new EmbeddingResponse(embeddings);
        }

        @Override
        public float[] embed(Document document) {
            return vector(document.getText());
        }

        private static float[] vector(String text) {
            String t = text.toLowerCase();
            boolean tired = t.contains("tired") || t.contains("exhausted") || t.contains("burnt");
            return tired ? new float[] {1f, 0.1f} : new float[] {0.1f, 1f};
        }
    }

    // In place of Oracle: Spring AI's SimpleVectorStore, which keeps vectors in memory.
    // It's a VectorStore too, so CheckInSearch can't tell the difference.
    @TestConfiguration
    static class FakeSearch {
        @Bean
        VectorStore vectorStore() {
            return SimpleVectorStore.builder(new FakeEmbeddingModel()).build();
        }
    }

    @Autowired
    MockMvc mvc;

    @Test
    @DisplayName("a feeling finds the note that matches it, closest first")
    void closestFirst() throws Exception {
        String goal = createGoal();
        checkIn(goal, "2026-11-02", "Great week, ran three times");
        checkIn(goal, "2026-11-09", "Exhausted, skipped two runs");

        // "burnt out" isn't in either note, but the tired one is closest.
        mvc.perform(get(goal + "/check-ins/search").param("q", "burnt out"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].checkIn.note").value("Exhausted, skipped two runs"))
                .andExpect(jsonPath("$[0].score").value(1.0));
    }

    @Test
    @DisplayName("search only returns check-ins from the goal you asked about")
    void onlyThisGoal() throws Exception {
        String running = createGoal();
        String reading = createGoal();
        checkIn(running, "2026-11-02", "So tired this week");
        checkIn(reading, "2026-11-02", "Too tired to read");

        mvc.perform(get(running + "/check-ins/search").param("q", "tired"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].checkIn.note").value("So tired this week"));
    }

    @Test
    @DisplayName("reindex twice → no copies")
    void reindexTwice() throws Exception {
        String goal = createGoal();
        checkIn(goal, "2026-11-02", "Exhausted");
        checkIn(goal, "2026-11-09", null);                                   // no note: nothing to embed

        mvc.perform(post(goal + "/check-ins/reindex"))
                .andExpect(jsonPath("$.indexed").value(1));
        mvc.perform(post(goal + "/check-ins/reindex"))
                .andExpect(jsonPath("$.indexed").value(1));

        // Embedded on save, then reindexed twice, and still only one result.
        mvc.perform(get(goal + "/check-ins/search").param("q", "tired"))
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    @DisplayName("empty query → 400")
    void emptyQuery() throws Exception {
        String goal = createGoal();
        mvc.perform(get(goal + "/check-ins/search").param("q", "  "))
                .andExpect(status().isBadRequest());                         // 400
    }

    // Creates a goal and returns its address, like /api/goals/1.
    private String createGoal() throws Exception {
        return mvc.perform(post("/api/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "title": "Run a half marathon" }
                                """))
                .andReturn().getResponse().getHeader("Location");
    }

    // Checks in for the week of that date, with that note (or none).
    private void checkIn(String goal, String date, String note) throws Exception {
        String noteJson = note == null ? "null" : "\"" + note + "\"";
        mvc.perform(post(goal + "/check-ins")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "onTrack": true, "note": %s, "date": "%s" }
                                """.formatted(noteJson, date)))
                .andExpect(status().isCreated());
    }
}
```

And one more test file for when search is **off**, which is how the app runs without both profiles. `src/test/java/com/techmas/goal_tracker/checkin/CheckInSearchOffTest.java`:

```java
package com.techmas.goal_tracker.checkin;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// Without a vector store (the normal test setup), search is off.
// Check-ins still work; only search answers 503.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CheckInSearchOffTest {

    @Autowired
    MockMvc mvc;

    @Test
    @DisplayName("search switched off → check-ins still save, search answers 503")
    void searchOff() throws Exception {
        String goal = mvc.perform(post("/api/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "title": "Run a half marathon" }
                                """))
                .andReturn().getResponse().getHeader("Location");

        mvc.perform(post(goal + "/check-ins")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "onTrack": false, "note": "Exhausted" }
                                """))
                .andExpect(status().isCreated());                                // 201, as before

        mvc.perform(get(goal + "/check-ins/search").param("q", "tired"))
                .andExpect(status().isServiceUnavailable())                      // 503
                .andExpect(jsonPath("$.detail").value("Search is switched off: run with the oracle and ai profiles"));
    }
}
```

```bash
./mvnw test
```

All green, 23 tests, and nothing called OCI.

## 6. TRY IT

Start the app with **both** profiles:

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=oracle,ai
```

On this first start, the store creates the `CHECK_IN_VECTORS` table.

### Embed the notes you already have

For each goal that has check-ins with notes (ids from `GET /api/goals`; here it's `1`):

```bash
curl -X POST localhost:8080/api/goals/1/check-ins/reindex
```

```json
{"indexed":3}
```

The number is how many notes that goal has, so yours will be different. A goal with no notes yet answers `{"indexed":0}`, which is fine.

### Make a practice goal

Search needs a few notes to choose between, so make a practice goal and give it five weeks of check-ins:

```bash
curl -X POST localhost:8080/api/goals -H "Content-Type: application/json" -d '{"title":"Practice: search my check-ins"}'
```

Note the `id` it sends back, and put it in place of `5` here:

```bash
G=localhost:8080/api/goals/5/check-ins
curl -X POST $G -H "Content-Type: application/json" -d '{"onTrack":true,  "date":"2026-11-02", "note":"Ran three times, felt strong and fast"}'
curl -X POST $G -H "Content-Type: application/json" -d '{"onTrack":false, "date":"2026-11-09", "note":"Exhausted after work, skipped two runs"}'
curl -X POST $G -H "Content-Type: application/json" -d '{"onTrack":true,  "date":"2026-11-16", "note":"Long run on Sunday, 12 km without stopping"}'
curl -X POST $G -H "Content-Type: application/json" -d '{"onTrack":false, "date":"2026-11-23", "note":"Knee hurt so I rested all week"}'
curl -X POST $G -H "Content-Type: application/json" -d '{"onTrack":false, "date":"2026-11-30", "note":"Couldn'"'"'t get out of bed, everything felt like too much"}'
```

Each one is a `201`, the same as before. They take about a second each, a little longer than before, because the embedding happens inside that `POST`.

### Search three ways

`--data-urlencode` takes care of the spaces in the query:

```bash
curl -G $G/search --data-urlencode "q=knee"
curl -G $G/search --data-urlencode "q=injury"
curl -G $G/search --data-urlencode "q=tired"
```

You get back up to 5 matches, closest first:

```json
[
  {"score":0.56,"checkIn":{"id":12,"goalId":5,"weekOf":"2026-11-09","onTrack":false,"note":"Exhausted after work, skipped two runs","createdAt":"..."}},
  {"score":0.51,"checkIn":{"id":15,"goalId":5,"weekOf":"2026-11-30","onTrack":false,"note":"Couldn't get out of bed, everything felt like too much","createdAt":"..."}},
  ...
]
```

What we got:

| Query | What kind | Top result |
|---|---|---|
| `knee` | a word that's in a note | *Knee hurt so I rested all week* |
| `injury` | a word with the same meaning | *Knee hurt so I rested all week*, though "injury" appears nowhere |
| `tired` | a feeling | *Exhausted after work...*, then *Couldn't get out of bed...* |

Your scores may differ a little from ours, but the order should be the same.

### See a vector

On your database's page, open **Database Actions → SQL** (like Day 9), paste this and click ▶ **Run Statement**:

```sql
SELECT content,
       json_serialize(metadata) AS metadata,
       vector_dimension_count(embedding) AS dimensions,
       embedding
FROM local_dev.check_in_vectors;
```

Each row is one note, with its labels (`{"checkInId":12,"weekOf":"2026-11-09","goalId":5}`), `1024` in the dimensions column, and then the vector itself: `[4.957E-002, -2.857E-002, ...]`, 1024 numbers long. That list is what "meaning as numbers" looks like up close.

When you're done, delete the practice goal. Its check-ins and its vectors go with it:

```bash
curl -X DELETE localhost:8080/api/goals/5
```

## IF IT DOESN'T WORK

- **`503` on search:** both profiles need to be on: `oracle,ai`. One of the two isn't enough.
- **The app won't start: `required a bean of type 'org.springframework.ai.embedding.EmbeddingModel'`:** `vectorstore: type: none` is missing from `application.yaml`. If it's `./mvnw test` that fails, it's missing from the **test** yaml.
- **Search returns `[]` for a goal that has notes:** those notes were saved before today. Run `POST .../check-ins/reindex` for that goal. If it's still empty after that, check that `goalId` and `checkInId` are `Math.toIntExact(...)` in `toDocument`. A `Long` is silently dropped, so the filter never matches.
- **`WARN ... Couldn't embed check-in 7: ... ORA-51803: Vector dimension count must match the dimension count specified in the column definition`:** `spring.ai.oci.genai.embedding.dimensions` and `spring.ai.vectorstore.oracle.dimensions` aren't the same number. Search then fails with `500` and `ORA-51808 ... Encountered (1024, 256)`. To change the size after the table exists, make both numbers match, drop the table in Database Actions (`DROP TABLE local_dev.check_in_vectors PURGE;`), restart, and reindex.
- **`WARN ... Couldn't embed check-in 7: ... (404, 404, false) Authorization failed or requested resource not found`:** OCI refused the request, usually because of a wrong compartment OCID in `local.properties`. The check-in itself is saved. Fix the OCID, then reindex. Day 13's list covers the other OCI errors.
- **`bad SQL grammar [create table if not exists CHECK_IN_VECTORS ...` with `Function "SYS_GUID" not found`:** the store is talking to H2, not Oracle. The `oracle` profile is on, but `application-oracle.yaml` isn't being read. Check it's in `src/main/resources`, next to `application.yaml`, and that the profile is spelled `oracle` in the run command.

## ✅ CHECKPOINT

- [ ] `./mvnw test` green, without calling OCI
- [ ] New check-ins with notes get embedded (you can see them in `CHECK_IN_VECTORS`)
- [ ] Searching a feeling finds notes that never use that word
- [ ] Search only returns check-ins from the goal you asked about
- [ ] Old notes are searchable after `reindex`

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: the AI coach.
