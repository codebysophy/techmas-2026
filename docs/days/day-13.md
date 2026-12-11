# Java + OCI Generative AI

> **In one sentence:** today our Spring Boot app sends its first prompt to OCI Generative AI and gets an answer back, using **Spring AI**, the AI toolkit built for Spring.

## HOW WE'LL TALK TO THE MODEL

We use two libraries that work as a pair: **one is the common language, the other is the translator for one cloud.**

**Spring AI** is the common language. It gives us the Java types we'll use all week, and none of them know anything about OCI:

- `ChatModel`: send a prompt, get text back
- `ChatClient`: a friendlier way to build that prompt
- `EmbeddingModel`: text → numbers (Day 15)

**Spring AI Oracle** is Oracle's translator. It does the OCI-specific work behind those types: it reads your key from `~/.oci/config`, signs every request, and sends the prompt to OCI Generative AI in the region and with the model you choose.

**What's the benefit?**

- Switching AI provider later means changing a dependency and some settings, not our Java code.
- Tests can swap in a fake `ChatModel` that never calls OCI (Day 14).

We switch AI on with a **profile**, like the `oracle` profile on Day 9. No profile → no AI, and the app works exactly like before.

## WHAT WE'RE BUILDING TODAY

1. **Make an API key** so the app can prove who it is to OCI
2. **Add three dependencies**
3. **Keep AI off by default**, on in an `ai` profile
4. **Ask the model something** from a tiny endpoint

## 1. MAKE AN API KEY

In the OCI Console:

1. Top right → your profile → **My profile** → **Tokens and keys** (or **API keys**) → **Add API key**.
2. **Generate API key pair** → **Download private key**.
3. Click **Add**. OCI shows a **Configuration file preview**. Copy it.

### Where the key goes

Create a folder called `.oci` in your **home folder** (`~/.oci` on Mac/Linux, `C:\Users\<you>\.oci` on Windows). Put the preview you copied in a file called `config` inside it, move the downloaded `.pem` file in too, and point the `key_file=` line at it.

**Why there?** The app looks in `~/.oci` by default, and because it's outside the project it can never be committed by accident. **Never put this key in your project folder.**

**This is for local/dev only.** The key lets the app run on your own machine. When we deploy on Day 20, the server gets access to AI without a key file.

### Find your compartment's OCID

The key says **who** is asking. The app also has to say **where** the request runs: your `goal_tracker_2027` compartment from Day 5. OCI uses it to check you're allowed and to track what it costs.

APIs don't use the name, they use the **OCID** (Oracle Cloud ID), a long unique ID that starts with `ocid1.compartment.`.

☰ Menu → **Identity & Security** → **Compartments** → `goal_tracker_2027` → **Copy** next to OCID.

Now save it in your project, in the same `local.properties` file as your database password from Day 9. Open it (it's in the `goal-tracker` folder, next to `pom.xml`) and add a second line, pasting your OCID in place of `<your-ocid>`:

```
DB_PASSWORD=the local_dev password
OCI_COMPARTMENT_ID=<your-ocid>
```

It's already in `.gitignore`, so the OCID never gets committed either. (Skipped Oracle on Day 9? Then create `local.properties` with just the `OCI_COMPARTMENT_ID` line, and add `local.properties` to `.gitignore`.)

In step 3 we'll tell the `ai` profile to read this file when it starts.

## 2. ADD THE DEPENDENCIES

Add these to `pom.xml`, inside `<dependencies>`:

```xml
<!-- Spring AI for OCI Generative AI -->
<dependency>
    <groupId>com.oracle.spring.ai</groupId>
    <artifactId>spring-ai-starter-model-oracle</artifactId>
    <version>2.0.1</version>
</dependency>
<!-- ChatClient: the friendly way to send prompts -->
<dependency>
    <groupId>org.springframework.ai</groupId>
    <artifactId>spring-ai-client-chat</artifactId>
    <version>2.0.1</version>
</dependency>
<!-- How the OCI library sends requests over the internet -->
<dependency>
    <groupId>com.oracle.oci.sdk</groupId>
    <artifactId>oci-java-sdk-common-httpclient-jersey3</artifactId>
    <version>3.89.1</version>
</dependency>
```

What each one does:

1. **`spring-ai-starter-model-oracle`:** Spring AI Oracle, the translator from the top of the page. It brings in Spring AI's `ChatModel` and `EmbeddingModel` and connects them to OCI Generative AI.
2. **`spring-ai-client-chat`:** adds `ChatClient`, the friendlier way to write prompts. The starter doesn't include it, so we add it ourselves.
3. **`oci-java-sdk-common-httpclient-jersey3`:** the part that actually sends requests over the internet. This one's the surprise: the OCI library needs it but doesn't bring it in, so without it the app won't start and says *"No http provider available"*.

**These versions go together.** `2.0.1` is the Spring AI Oracle version, and the other two match what it was built with. If you ever upgrade one, upgrade all three.

## 3. AI OFF BY DEFAULT, ON WITH A PROFILE

The moment the starter is added, it tries to connect to OCI on every startup, even for tests. So we switch it off in the main settings:

`src/main/resources/application.yaml`, under `spring:`:

```yaml
  ai:
    model:
      chat: none
      embedding: none
```

And in `src/test/resources/application.yaml` too (remember: on Day 11 the test file *replaces* the main one):

```yaml
  ai:
    model:
      chat: none
      embedding: none
```

Then a new file, `src/main/resources/application-ai.yaml`, that switches it on:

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
```

Two lines to know:

- **`import: optional:file:local.properties`** reads the `local.properties` file from step 1, the same way the `oracle` profile does. `optional:` means the app still starts if the file isn't there.
- **`${OCI_COMPARTMENT_ID}`** means "fill this in from `OCI_COMPARTMENT_ID`", which now comes from your `local.properties`. Your OCID stays out of this file, so it's safe to commit.

- **`max-tokens: 1000`** is the longest answer the model may give. Leave it out and OCI's default is about 20 tokens, so answers stop mid-sentence. 1000 is plenty, including tomorrow's 12 milestones.

Set `region` to your home region from Day 5.

## 4. ASK IT SOMETHING

A tiny endpoint: `GET /api/ai/ask?q=...` sends your question to the model and gives back its answer.

Create `src/main/java/com/techmas/goal_tracker/ai/AskController.java`:

```java
package com.techmas.goal_tracker.ai;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

//   GET /api/ai/ask?q=... → sends your question to the AI model and returns its answer
@RestController
public class AskController {

    // What we send back: the question, and the model's answer.
    record Answer(String question, String answer) {}

    // ObjectProvider<ChatModel> means "a ChatModel, IF there is one".
    // Without the ai profile there's no ChatModel, and asking for a plain
    // ChatModel here would stop the whole app from starting.
    private final ObjectProvider<ChatModel> chatModel;

    public AskController(ObjectProvider<ChatModel> chatModel) {
        this.chatModel = chatModel;
    }

    @GetMapping("/api/ai/ask")
    public Answer ask(@RequestParam String q) {
        // 1. An empty question is our mistake to catch, not the model's: 400.
        if (q.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "q can't be empty");
        }

        // 2. No ChatModel → AI is switched off: 503 Service Unavailable.
        ChatModel model = chatModel.getIfAvailable();
        if (model == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "AI is switched off: run with the ai profile");
        }

        // 3. Wrap the model in a ChatClient, send the question, and take the text that comes back.
        String answer = ChatClient.create(model)
                .prompt()
                .user(q)
                .call()
                .content();

        return new Answer(q, answer);
    }
}
```

**Why `ObjectProvider<ChatModel>`?** With AI off there is no `ChatModel`. If the constructor asked for a plain `ChatModel`, the whole app would refuse to start. `ObjectProvider` means "one, if there is one", and `getIfAvailable()` gives back `null` when there isn't, so we can answer `503` instead.

**What the `ChatClient` chain does,** one line at a time:

| Line | What it does |
|---|---|
| `ChatClient.create(model)` | Wraps the OCI model in Spring AI's friendlier API |
| `.prompt()` | Starts a new, empty request |
| `.user(q)` | Adds your question as the **user message**. Tomorrow we add a `.system(...)` message with the rules |
| `.call()` | Sends it to OCI and waits for the whole answer. The only line that goes over the internet |
| `.content()` | Keeps just the answer's text. Tomorrow we swap this for `.entity(...)` to get Java records back |

| Request | AI off | AI on |
|---|---|---|
| `?q=Give+me+a+tip` | `503` "AI is switched off: run with the ai profile" | `200` `{"question": ..., "answer": ...}` |
| `?q=` (empty) | `400` | `400` |

### Test the AI-off case

Tests run with AI off, so we can check the `503` without ever calling OCI. Create `src/test/java/com/techmas/goal_tracker/ai/AskApiTest.java`:

```java
package com.techmas.goal_tracker.ai;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// Tests run without the ai profile (AI is off in src/test/resources/application.yaml),
// so these check what happens when there's no model. They never call OCI.
@SpringBootTest
@AutoConfigureMockMvc
class AskApiTest {

    @Autowired
    MockMvc mvc;

    @Test
    @DisplayName("AI switched off → 503 that says how to turn it on")
    void aiOff() throws Exception {
        mvc.perform(get("/api/ai/ask").param("q", "Give me one tip"))
                .andExpect(status().isServiceUnavailable())                                       // 503
                .andExpect(jsonPath("$.detail").value("AI is switched off: run with the ai profile"));
    }

    @Test
    @DisplayName("empty question → 400")
    void emptyQuestion() throws Exception {
        mvc.perform(get("/api/ai/ask").param("q", "  "))
                .andExpect(status().isBadRequest());                                              // 400
    }
}
```

```bash
./mvnw test
```

### Let's call it

Run it with both profiles (Oracle database + AI):

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=oracle,ai
```

```bash
curl "localhost:8080/api/ai/ask?q=Give+me+one+tip+for+keeping+a+new+year+goal"
```

After a few seconds, the model answers:

```json
{"question":"Give me one tip for keeping a new year goal","answer":"..."}
```

The wording is up to the model, and it picks its words with some randomness: ask twice and you get two different answers.

Now stop the app and start it **without** `ai`:

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=oracle
```

The same curl now gets:

```json
{"detail":"AI is switched off: run with the ai profile","status":503,"title":"Service Unavailable"}
```

## IF IT DOESN'T WORK

- **`Can't load the default config from ~/.oci/config`:** the `ai` profile is on but the config file isn't where step 1 put it.
- **`No http provider available`:** the third dependency is missing.
- **`401 INVALID_AUTHENTICATION_INFO`:** the key in `~/.oci/config` doesn't match the one you uploaded, or the `fingerprint` line is wrong.
- **The answer stops mid-sentence:** `max-tokens` is missing from `application-ai.yaml`.
- **`404` / model not found:** your region doesn't run that model on demand. Check Day 5's region table.
- **Tests fail with an OCI error:** the `none` lines are missing from `src/test/resources/application.yaml`.

## ✅ CHECKPOINT

- [ ] `~/.oci/config` and your key, outside the project
- [ ] Your compartment OCID in `local.properties`, next to your database password
- [ ] `./mvnw test` still green with AI off
- [ ] `/api/ai/ask` answers with the `ai` profile on, and says 503 without it

**Stuck?** Compare yours with the code in [the repo]({{REPO}}).

Tomorrow: a prompt that turns a goal into 12 milestones the app can actually save.
