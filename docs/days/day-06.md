# Hello, Spring Boot

> **In one sentence:** today we create the backend, the Java app that will hold all our logic, and get it to answer its first request in your browser.

## WHAT SPRING BOOT IS

Writing a web server from scratch means handling network connections, parsing requests, and a lot of setup nobody enjoys. **Spring Boot** is framework that does all of that for you, so you only write the part that's yours: *"when someone visits this address, do this."*

It's the most common way companies build Java backends, so it's the one worth learning.

## 1. GENERATE THE PROJECT

Go to [start.spring.io](https://start.spring.io) and fill it in exactly like this:

| Setting | Pick |
|---|---|
| Project | **Maven** |
| Language | **Java** |
| Spring Boot | the version it picks for you (not one marked SNAPSHOT) |
| Group | `com.techmas` |
| Artifact | `goal-tracker` |
| Packaging | **Jar** |
| Configuration | **YAML** |
| Java | **27** |

Then click **Add dependencies** and add **Spring Web**. Click **Generate**. You get a zip. Unzip it somewhere you'll find it again.

**What is Spring Web?** A **dependency** is a library someone else wrote that we add to our project. Spring Web is the one that turns our app into a web server. It gives us:

- **A built-in server**, the part that listens for requests. Without it the app would start, have nothing to do, and stop.
- **The web annotations** we use in step 3 to say which address runs which code.
- **JSON conversion**, which from tomorrow turns our Java objects into the data the frontend reads.

It's the only one we need today. We'll add the others on the day we first use them.

**what is Maven?** Maven is the **build tool**: it downloads our dependencies, turns our code into something the computer can run, and starts the app. The other choice is Gradle, and both work. We use Maven because it's the one most Java teams use, and its one file, `pom.xml`, is a plain list that's easy to read.

**what is YAML?** Every Spring Boot app has one settings file, and **YAML** is one of the two ways to write it. It groups related settings under a shared heading, using indentation:


## 2. OPEN IT

In VS Code: **File → Open Folder**, pick the `goal-tracker` folder. If it asks whether you trust the authors, say **Yes, I trust the authors** (it's you). This matters: without it, VS Code won't run your code.

Wait until the bottom bar stops saying **Java: Importing** or **Building**. It's downloading Spring Boot the first time. No Java support at all? Install the **Extension Pack for Java** from the Extensions panel.

*Using IntelliJ? **File → Open**, pick the folder, and wait for the bottom progress bar.*

What you got:

```
goal-tracker/
├── pom.xml              ← the shopping list: which libraries we use
├── mvnw, mvnw.cmd       ← builds and runs the app (no Maven install needed)
├── .mvn/                ← settings for mvnw
├── HELP.md              ← links to docs 
├── .gitignore           ← files Git should skip
├── .gitattributes       ← more Git settings (leave it alone)
└── src/
    ├── main/java/com/techmas/goal_tracker/
    │   └── GoalTrackerApplication.java   ← where the app starts
    ├── main/resources/
    │   ├── application.yaml              ← app settings (just the app name for now)
    │   ├── static/                       ← empty; for web files like images (we won't use it)
    │   └── templates/                    ← empty; for HTML pages built by Java (we won't use it)
    └── test/java/com/techmas/goal_tracker/
        └── GoalTrackerApplicationTests.java   ← a starter test
```

## 3. WRITE YOUR FIRST ENDPOINT

An **endpoint** is an address your app answers. In the file explorer, open `src/main/java/com/techmas/goal_tracker`. Right-click `goal_tracker` → **New Folder** → `hello`. Then right-click `hello` → **New File** → `HelloController.java`, and paste:

```java
package com.techmas.goal_tracker.hello;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HelloController {

    @GetMapping("/hello")
    public String hello(@RequestParam(defaultValue = "Techmas") String name) {
        return "Hello, " + name + "! 🎄";
    }
}
```

The three words with `@` in front are **annotations**: notes to Spring.

- `@RestController`: "this class answers web requests"
- `@GetMapping("/hello")`: "run this method when someone visits /hello"
- `@RequestParam`: "read `name` from the address, and use Techmas if it's missing"

## 4. RUN IT

Open `GoalTrackerApplication.java` and click the small **Run** link just above `main`. Or, in a terminal inside the project folder (**Terminal → New Terminal** in VS Code):

```bash
./mvnw spring-boot:run
```

(Windows: `mvnw spring-boot:run`)

When you see **`Started GoalTrackerApplication`**, open:

- [http://localhost:8080/hello](http://localhost:8080/hello) → `Hello, Techmas! 🎄`
- [http://localhost:8080/hello?name=Sophy](http://localhost:8080/hello?name=Sophy) → put your own name in

`localhost` means "this computer." `8080` is the door (port) the app listens on.

## IF IT DOESN'T WORK

- **`Port 8080 was already in use`:** another app is running there. Stop your other run (the red ■ in the toolbar at the top, or **Ctrl+C** in the terminal) and try again.
- **Red squiggles everywhere:** it's still downloading. Wait for the bottom bar to finish. Still red after that? Open the command palette (**Cmd/Ctrl+Shift+P**) → **Java: Clean Java Language Server Workspace**.
- **No Run link above `main`:** first check the bottom-left corner for **Restricted Mode**. If it's there, click it → **Trust**. Otherwise the Java extension isn't loaded yet: wait for the import, or use the `./mvnw spring-boot:run` command.
- **`release version 27 not supported`:** your editor is using an old JDK. Command palette → **Java: Configure Java Runtime** → set the project's JDK to 27. (IntelliJ: **File → Project Structure → SDK** → 27.)

## ✅ CHECKPOINT

- [ ] The app starts and prints `Started GoalTrackerApplication`
- [ ] `/hello` says hello in your browser
- [ ] `/hello?name=YOURNAME` says hello to you

## THE CODE

Everything we build lives in one public repo: [codebysophy/goal-tracker]({{REPO}}). Today's project is already there, and new code is added every week as we go.

Use it to compare against yours when something doesn't match, or to catch up if you fall behind.

Tomorrow we turn this into a real API that saves goals.
