<div align="center">

<img src="docs/img/logo.png" width="112" alt="TLK Studio logo: a green star with black eyes and a ring">

# TLK Studio

**Run Claude, Codex and Gemini side by side on one canvas.**<br>
A free workspace for people who work with more than one AI agent at a time. For Windows, with new builds for Mac and Linux.

[**Download**](https://github.com/Talkdedsec/tlk-studio/releases/latest) · [**Website**](https://talkdedsec.github.io/tlk-studio/) · [**Guide**](https://talkdedsec.github.io/tlk-studio/guide.html) · [What to know first](#what-to-know-first) · [Türkçe](README.tr.md)

<img src="docs/img/canvas.webp" width="920" alt="A TLK Studio canvas: two linked chats with Claude and Codex, two more chats, a release checklist and a progress card">

</div>

> [!NOTE]
> The first release and the website are not published yet, so the Download, Website and Guide links do not open for now. Until then, [build it yourself](#build-it-yourself).

## Why TLK Studio

- **See every agent at once.** Each chat is a card. Put them next to your notes, web pages, terminals and sketches, and zoom out to see the whole project.
- **Let them work in turns.** Draw an arrow from one chat to another and press **Start**. One writes, the next one reviews, and it stops when the reviewer is satisfied or the limit is reached.
- **Use the accounts you already have.** TLK Studio runs the official Claude Code, Codex and Antigravity (Gemini) programs on your computer. It sells nothing and has no account of its own.
- **You decide what they may do.** Every chat is set to read-only, ask first, can edit or unrestricted. You can see what changed and undo it file by file.
- **Your work stays in ordinary files.** Chats, notes and canvases live in a folder you choose. Notes are plain Markdown and canvases use the open JSON Canvas format.

<img src="docs/img/canvas.gif" width="800" alt="Zooming from the whole canvas into one chat and back out">

## What is inside

| Part | What it does |
|---|---|
| **Canvas** | Chats, notes, web pages, terminals, sketches, images and live folders as cards. Groups, arrows, ready-made layouts |
| **Project files on the canvas** | Put a folder or a code file next to the chat, edit it there and watch it change. Right-click to show it in its folder, open it in your editor, rename or copy it |
| **Flows** | Arrows pass a reply on. Reviewer steps, a separate path for when something fails, a manager that hands out work, schedules, and limits on rounds, time and tokens |
| **Task board** | Write jobs as cards and drop them on an agent. Open GitHub issues can become tasks, and finished work goes back as a pull request after you have seen it |
| **Race** | The same job for two to four agents in separate copies. Compare file by file and keep one |
| **Day summary** | What each agent did today, what it used and what is unfinished |
| **Focus** | A few chats tiled on one screen. Ask them all the same thing in one go |
| **Chats** | Branching, going back, scheduled messages, images and files, several folders, separate Git worktrees |
| **Make anything** | Ask a chat for a game, a tool or a change to the app itself: a panel, a button, a command, another look. It builds it and you use it right there. Mods can be shared as one file |
| **Move from another app** | Bring skills, MCP servers and APIs from Claude Code, Claude Desktop, Codex, Cursor, VS Code and more. Have an AI check what's missing |
| **Any model** | Add OpenAI, Anthropic, Gemini, OpenRouter, DeepSeek, Mistral or any OpenAI-compatible address with your key. Ollama and LM Studio need none. Runs through the Codex app |
| **Built-in browser** | An agent can open a page, read it and click. It asks before buying, sending or deleting, unless its access is Unrestricted |
| **Your own browser** | For jobs on your accounts, such as posting a video. The agent uploads the file and writes the caption. It asks for each file and before the final button; unless its access is Unrestricted, it also asks for each site. Off until you turn it on |
| **Agents that know the app** | Say what you want and the chat picks the tools. It adds cards, tidies the canvas, starts other chats, reads a terminal, opens tabs, puts two files side by side, shows a panel or a settings page, all from the inside, so your mouse and keyboard stay yours. Several steps can run in one go, which means fewer round trips and fewer tokens. It stays within the permission you gave it |
| **Sub-chats** | An agent can split a big job and run up to six sub-chats at once, with any agent you have installed, then collect their answers. It asks you before giving one wider permission than its own |
| **Open from anywhere** | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Space</kbd> brings up a small Assistant window over whatever you are doing, while TLK Studio is running. <kbd>Esc</kbd> hides it |
| **Other programs** | Windows only. An agent can press buttons and fill in text fields in your open programs without moving your mouse or typing on your keyboard. It asks for each program. Off until you turn it on |
| **Voice** | Talk instead of typing, or talk to the Assistant hands-free: it does what you say and reads the answer aloud. Speech is recognised on your computer, and the audio never leaves it |
| **Phone** | Read chats and answer questions from your phone on the same network |
| **The rest** | Search across everything, themes, custom shortcuts, usage limits at a glance, English and Turkish |

<img src="docs/img/mods.webp" width="820" alt="A daily goals panel made from one message, open beside the chat that built it">

<img src="docs/img/race.webp" width="820" alt="A race: two agents' results for the same job, compared file by file">

<img src="docs/img/focus.webp" width="820" alt="Focus: three chats with Claude, Codex and Gemini tiled side by side">

## Get started

You need Windows 11, or a recent Mac or Linux, and at least one agent program. TLK Studio can install one and open its sign-in for you on first launch. To do it yourself, run the ones you use:

```powershell
winget install Anthropic.ClaudeCode
```

```powershell
winget install OpenAI.Codex
```

```powershell
winget install Google.AntigravityCLI
```

On Mac and Linux the makers offer a one-line installer instead:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

1. Sign in to each agent once, by running `claude`, `codex` or `agy` in a terminal.
2. From the [latest release](https://github.com/Talkdedsec/tlk-studio/releases/latest), download and open `TLK-Studio-Setup` on Windows (no admin rights needed), the `.dmg` on Mac, or the `.deb` or `.AppImage` on Linux.
   On Windows you can also skip the installer: unzip `TLK-Studio-Portable` anywhere and open `TLK Studio.exe`. Settings and chats stay in that folder. It does not update itself.
3. Choose a folder for your work, pick an agent and start with one of the ready-made layouts.

GitHub Copilot CLI and OpenCode appear in the list too if you have them, and you can add any other agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com).

> [!NOTE]
> The installers are not code-signed, so Windows SmartScreen or macOS may warn about them. On a Mac, allow it in System Settings, Privacy & Security. You can always [build it yourself](#build-it-yourself).

## An example: writer and reviewer

1. On an empty canvas choose the **Writer and reviewer** layout.
2. Write the job into the first chat, for example *“Entries are lost when the phone goes offline. Fix it and add a test.”*
3. Press **Start** on the frame. The writer's reply goes to the reviewer, and the reviewer either approves it or sends it back with notes.
4. A loop stops after three rounds unless you change the limit. **Stop** ends it at any time.

| Shortcut | What it does |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Search everything |
| <kbd>Ctrl</kbd>+<kbd>N</kbd> | New chat |
| <kbd>Ctrl</kbd>+<kbd>J</kbd> | Go to the chat that is waiting for you |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> | Start or finish dictation |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> | Talk to the Assistant, turn it off |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> | Show files |
| <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Space</kbd> | Open the small Assistant window from any program |

You can change these and the other main shortcuts in Settings.

## What to know first

- **Agents act on real files.** In *Unrestricted* an agent can run commands without asking. Start with *Ask first*, and keep your project in Git.
- **The agents are separate products.** Your messages go to Anthropic, OpenAI or Google through their own programs, under their terms and your plan.
- **Mods run on your computer.** Each one shows what it wants before it is installed, reaches only the sites it named and asks before every new command. Install only files from people you trust. <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> turns them all off.
- **Using other programs has limits.** It works only on Windows and only with programs that allow it; some do not report their buttons at all. Known password managers are never opened or read. Terminals and browser windows can only be looked at, and programs running as administrator cannot be used. You type passwords and card details yourself. What an agent reads in a window goes to that agent's maker, like your messages.
- **The phone page is not encrypted.** It is off until you turn it on, and it is meant for your home network only. Unrestricted cannot be chosen from a phone.
- **Voice needs a one-time download.** Up to about 1.3 GB, only when you turn it on. On Mac and Linux, run `brew install whisper-cpp` once first. A short sentence takes about half a second on an NVIDIA card and longer without one.
- **Remote folders do a little less.** Chats in a folder on another machine (over SSH) have no undo and no separate copy. They can use the app's own tools if the server allows port forwarding, and each change asks you first.
- **Changes and separate copies need Git 2.31 or newer.**
- **GitHub features use `gh`.** Install [GitHub CLI](https://cli.github.com) and sign in once. A send is stopped if a file looks like it holds a key, but look at the list yourself too.
- **It is version 0.1.** Windows 11 is the best tested. The Mac and Linux builds are installed and tried automatically on Apple silicon and Intel Macs and on Ubuntu, including chats, flows and a real SSH server, but nobody has used them day to day yet. The phone page and live microphone have had little testing.

There is no telemetry. Apart from the agents and the pages you open, the app contacts GitHub once a day to look for a new version, which you can turn off. It installs one only when you press the button, after checking the file. It also downloads the voice files if you ask for them. More in [SECURITY.md](SECURITY.md).

## Build it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer. On Linux you also need Python 3, make and a C++ compiler (`sudo apt install python3 make g++`).

```powershell
git clone https://github.com/Talkdedsec/tlk-studio.git
```

```powershell
cd tlk-studio
```

```powershell
npm ci
```

```powershell
npm run dist
```

The installer appears in `dist`. On a Mac use `npm run dist:mac`, on Linux `npm run dist:linux`. `npm run dev` starts the app from source and `npm test` runs the tests. The interface is written in Turkish and translated in `src/shared/en.json`; a test fails if a translation is missing.

## License and links

[MIT](LICENSE). The licenses of the packages it uses are in [THIRD-PARTY.txt](THIRD-PARTY.txt).

Claude, Codex, Gemini, Copilot and OpenCode names and logos belong to their owners. TLK Studio is an independent project and is not affiliated with them.

Made by Talkdedsec · [talkdedsec.com](https://talkdedsec.com) · [github.com/Talkdedsec](https://github.com/Talkdedsec)
