# Set up your dev environment

> **In one sentence:** today we install the three tools every Java developer uses: **Java itself, a code editor, and Git**. Then we prove they work.

## WHAT WE'RE INSTALLING

| Tool | What it is |
|---|---|
| **JDK 27** | Java Development Kit: lets your computer understand and run Java |
| **IntelliJ IDEA** (or VS Code) | Where you write code |
| **Git** | Saves every version of your code |
| **GitHub account** | Stores your code online |

## 1. INSTALL JAVA (JDK 27)

Java 27 is the latest version of Java, released in September 2026.

Download [Oracle JDK 27](https://www.oracle.com/java/technologies/downloads/). Pick the installer for your system (macOS or Windows) and click through.

**Check it worked.** Open Terminal (Mac) or PowerShell (Windows) and run:

```bash
java -version
```

✅ You should see something with **27** in it.

**Seeing a different number?** You have an older Java installed too, and your computer is still using that one. Uninstall the old one, then open a new terminal and check again.

## 2. INSTALL A CODE EDITOR

**Recommended:** [IntelliJ IDEA](https://www.jetbrains.com/idea/download/). It's the most common Java editor at work.

**Already use VS Code?** That works too. Install the **Java** extension by Oracle.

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

Run these three commands. If the first two print a version number and the third prints your name, you're ready for Day 6.

```bash
java -version
git --version
git config user.name
```


Tomorrow: we set up our free Oracle Cloud account.
