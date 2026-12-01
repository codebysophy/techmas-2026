# Set up your dev environment

> **In one sentence:** today we install the three tools every Java developer uses: **Java itself, a code editor, and Git**. Then we prove they work.

## WHAT WE'RE INSTALLING

| Tool | What it is | Analogy |
|---|---|---|
| **JDK 25** | Java Development Kit: lets your computer understand and run Java | The oven |
| **IntelliJ IDEA** (or VS Code) | Where you write code | The kitchen counter |
| **Git** | Saves every version of your code | Infinite undo + a time machine |
| **GitHub account** | Stores your code online | Cloud backup + your portfolio |

## 1. INSTALL JAVA (JDK 25)

Java 25 is the current **LTS** (Long-Term Support) version, the one companies actually use in production.

Download it from **one** of these:
- [Oracle JDK 25](https://www.oracle.com/java/technologies/downloads/)
- [Eclipse Temurin 25](https://adoptium.net/) (free and open source)

Pick the installer for your system (macOS: `.pkg`, Windows: `.msi`) and click through.

**Check it worked.** Open Terminal (Mac) or PowerShell (Windows) and run:

```bash
java -version
```

✅ You should see something with **25** in it.

## 2. INSTALL A CODE EDITOR

**Recommended:** [IntelliJ IDEA](https://www.jetbrains.com/idea/download/). It's the most common Java editor at work. The free version is all you need.

**Already use VS Code?** That works too. Install the **Extension Pack for Java**.

## 3. INSTALL GIT

- **Mac:** run `git --version` in Terminal. If it's not installed, macOS will offer to install it.
- **Windows:** download from [git-scm.com](https://git-scm.com/downloads).

Then tell Git who you are (use your own name and email):

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

## 4. MAKE A GITHUB ACCOUNT

Sign up at [github.com](https://github.com). Pick a professional username, because recruiters will see it.

## ✅ CHECKPOINT

Run these three commands. If all three print a version number, you're ready for Day 6.

```bash
java -version
git --version
git config user.name
```

## STUCK?

- **"java: command not found"**: close the terminal and open a new one. If it still fails, restart your computer (the installer needs the new PATH to load).
- **Wrong Java version showing?** You have an older one installed too. Uninstall it, or ask in the comments and I'll help.

## NO-CODE FRIENDS

You can skip installing today and still follow the whole series. Just watch the videos. On Day 17 we ask our app's data questions in plain English, with zero code, right in your browser.

Tomorrow: we set up our free Oracle Cloud account.
