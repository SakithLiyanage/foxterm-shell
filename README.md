# FOXTERM — A smarter little terminal

> **Live Demo:** https://sakith.me/foxterm-shell/  
> Built for the **SLIIT Mozilla Monthly Themed Coding Challenge (December 2026): Custom Terminal**  
> Official challenge page: https://itch.io/jam/custom-terminal-monthly-themed-challenge-sliitmozilla

FOXTERM is an original, frontend-only browser terminal emulator featuring a real command parser, a persistent in-memory virtual filesystem, 62 built-in commands (including all 25 required commands), a simulated download command with live progress telemetry, an offline fictional assistant (`moxyai`), an in-terminal file editor (`edit`/`nano`), and an interactive keyboard-native setup script runner inspired by SLIIT Mozilla's [MozKit](https://github.com/Mozilla-Campus-Club-of-SLIIT/mozkit).

> **Simulation Disclaimer**  
> Everything in FOXTERM — the virtual filesystem, `download` transfers, `moxyai` assistant responses, and `mozkit` setup script runs — is an **honest local simulation** running strictly inside your browser sandbox. FOXTERM never accesses your real disk, never executes operating-system shell commands, never calls external AI APIs, and never installs software on your computer.

---

## Features

- **Real Command Parser & Shell Engine (`foxsh`)**: Supports single/double quoted arguments, backslash escapes, `$VAR` and `~` expansion, glob wildcards (`*`, `?`), pipes (`|`), output and input redirection (`>`, `>>`, `<`), logical chaining (`&&`, `||`, `;`), shell variables (`NAME=value`, `$NAME`, `set`/`unset`/`export`) saved across reloads, history expansion (`!!`, `!n`), `Ctrl+R` reverse history search, command aliases, fuzzy "did you mean" suggestions, Tab autocomplete, inline ghost suggestions, and `Ctrl+C` cancellation.
- **Unix Text Toolkit**: `sort`, `uniq`, `cut`, `tr`, `rev`, `nl`, `tee`, `seq`, `base64`, `grep`, `head`, `tail` and `wc` all read files, piped text or `< file`, so classic pipelines work, e.g. `history | cut -c 6- | sort | uniq -c | sort -rn | head -n 5`.
- **Persistent Virtual Filesystem**: In-memory POSIX-like tree starting with `/home/fox`, `/home/fox/documents`, `/home/fox/projects`, `/home/fox/downloads`, `/etc`, and `/etc/mozkit/scripts`. Persists automatically to `localStorage` across page reloads and includes a confirmation-guarded reset.
- **Simulated Download Command (`download`)**: Live progress bar, percentage, simulated transfer speed, ETA, `Ctrl+C` cancellation, and a lightweight virtual receipt file saved in `~/downloads/`.
- **MoxyAI (`moxyai`)**: Friendly, witty offline assistant with thinking indicator, typing reveal, plain-English command explanations (`moxyai explain <cmd>`), contextual suggestions, jokes, and transparent offline disclosure.
- **MozKit-Inspired Module (`mozkit`)**: Interactive keyboard-driven setup selector (`↑/↓` or `j/k`, `/` search, `Enter` + MozKit's 3× Enter safety confirmation, `Esc` back, `Ctrl+C` quit) powered by declarative TOML profiles read live from `/etc/mozkit/scripts`.
- **Interactive File Editor (`edit` / `nano` / `vi`)**: Create or edit any virtual file right inside the terminal (`Ctrl+S` save, `Esc`/`Ctrl+X` cancel), including live `/etc/mozkit/scripts/*.toml` profiles that appear immediately in `mozkit`.
- **Premium Modern UI & Rich Animations**: Bundled Inter + JetBrains Mono variable fonts, frosted-glass terminal window over an animated aurora/grid backdrop with pointer spotlight, cinematic skippable boot sequence, Warp-style grouped command blocks (exit badge, execution duration, hover Copy & Re-run), rotating conic-gradient borders on active widgets, `Ctrl+K` Command Palette, spring toast notifications, 5 dark & light themes (`ember`, `daylight`, `mozkit`, `midnight`, `forest`), adjustable font size (`11–24px`), collapsible workspace sidebar with shared-layout sliding tab indicator, typewriter guided demo (`demo`), transcript `.txt` export (`export`), Konami code easter egg, and explicit Animation Mode toggle (`System` / `Full` / `Reduced`).

---

## Screenshots

![FOXTERM Boot Sequence](docs/screenshots/boot.png)

![FOXTERM Desktop Workspace](docs/screenshots/welcome.png)

![FOXTERM 960×600 itch.io Embed](docs/screenshots/itch-embed-960x600.png)

---

## Technology Stack

- **UI & Framework**: React 19, TypeScript (strict mode), Vite 6
- **Styling, Typography & Animation**: Tailwind CSS v4, Framer Motion, Lucide React, bundled Inter & JetBrains Mono variable fonts
- **State & Persistence**: Zustand + guarded `localStorage`
- **Testing**: Vitest, React Testing Library, Happy DOM

No backend, database, paid API, or API key is required.

---

## Architecture

```text
src/
├── core/          # UI-agnostic shell engine: parser, flags, registry, shell, highlight, suggest
├── fs/            # Isolated VirtualFS, POSIX path utilities, starter filesystem layout
├── commands/      # Modular typed commands (essentials, files, edit, text, calc, download, moxyai, mozkit, system)
├── moxyai/        # Offline intent matcher & response engine for MoxyAI
├── mozkit/        # Declarative TOML subset parser, profile loader, keyboard state machine & MPL-2.0 logo attribution
├── state/         # Zustand store, localStorage persistence, themes, transcript exporter
├── components/    # Reusable UI components (TitleBar, OutputView, PromptInput, Sidebar, CommandPalette, MozkitPanel, EditorPanel, fx/)
└── test/          # Unit & React Testing Library integration suites
```

---

## Setup & Scripts

### Prerequisites
- Node.js 20+ (tested on Node 22)
- npm 10+

### Run Locally
```bash
npm install
npm run dev
```
Open the URL printed by Vite (typically `http://localhost:5173`).

### Typecheck, Test & Production Build
```bash
npm run typecheck   # Strict TypeScript check
npm test            # Run all unit & UI integration tests (Vitest)
npm run build       # Typecheck + production bundle into dist/
npm run preview     # Preview the production build locally
```

### Deploy to GitHub Pages
Push to `main`, then enable **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in `.github/workflows/deploy.yml` automatically runs tests, builds `dist/`, and publishes to GitHub Pages (live at https://sakith.me/foxterm-shell/).

---

## Supported Commands

### Mandatory Challenge Commands (25)
| Command | Description | Example |
| --- | --- | --- |
| `help` | List commands or show detailed usage (`help <cmd>`) | `help ls` |
| `clear` | Clear visible terminal output (preserves history) | `clear` |
| `history` | Show previous commands with indexes (`-c` to clear) | `history 10` |
| `echo` | Print text, quoted strings, `$VAR`s, `-e` escapes | `echo "Hello fox!"` |
| `date` | Display current date & time (`-u`, `--iso`, `+FORMAT`) | `date "+%A, %d %B %Y"` |
| `ls` | List files & directories (`-a`, `-l`, `-h`, `-t`, `-S`, `-r`) | `ls -la` |
| `pwd` | Print virtual current working directory | `pwd` |
| `cd` | Navigate directories (`..`, `~`, `-`) | `cd documents` |
| `mkdir` | Create virtual directories (`-p` for parents) | `mkdir -p demo/src` |
| `touch` | Create empty files or update timestamps | `touch notes.txt` |
| `cat` | Display file contents with syntax highlighting (`-n`) | `cat README.md` |
| `rm` | Delete virtual files (`-r` for dirs, `-f` force, guards `/` & cwd) | `rm -r demo` |
| `rmdir` | Remove empty directories | `rmdir empty-dir` |
| `cp` | Copy virtual files or directories (`-r`) | `cp README.md README.bak` |
| `mv` | Move or rename virtual files & directories | `mv README.bak documents/` |
| `tree` | Display directory tree (`-a`, `-L depth`) | `tree -L 2` |
| `whoami` | Show virtual FOXTERM user identity | `whoami` |
| `uname` | Show simulated FoxOS system info (`-a`, `-s`, `-r`, ...) | `uname -a` |
| `neofetch` | Display FOXTERM system summary with ASCII fox art | `neofetch` |
| `download` | Simulate file download with progress bar, speed, ETA | `download --size 15MB fox.zip` |
| `calc` | Safe mathematical evaluator (recursive descent, zero `eval`) | `calc "sqrt(144) + 2^8"` |
| `uptime` | Display simulated session uptime (`-p`) | `uptime` |
| `theme` | List or switch themes (`ember`, `daylight`, `mozkit`, `midnight`, `forest`) | `theme mozkit` |
| `version` | Display application version | `version` |
| `exit` | End session and return to welcome screen | `exit` |

### Assistant, MozKit & Extra Commands
- **Assistant**: `moxyai` (`help`, `hello`, `about`, `joke`, `explain <cmd>`, `suggest`, or any natural question)
- **MozKit**: `mozkit` (`mozkit`, `mozkit list`, `mozkit show <id>`, `mozkit run <id>`, `mozkit about`)
- **Text, Editing & Search**: `edit` (`nano`, `vi`, `vim`, `write`), `grep`, `head`, `tail`, `wc`, `sort`, `uniq`, `cut`, `tr`, `rev`, `nl`, `tee`, `seq`, `base64`, `find`, `stat`
- **Shell & Variables**: `alias`, `unalias`, `set`, `unset`, `env`, `which`, `true`, `false`, `sleep`, plus `NAME=value` assignment and `export NAME=value`
- **Session**: `fontsize`, `sidebar`, `shortcuts`, `stats`, `export` (transcript), `reset`, `demo`, `banner`
- **Fun & Easter Eggs**: `fox`, `fortune`, `coffee`/`tea`, `sudo`

---

## Keyboard Shortcuts

| Keys | Action |
| --- | --- |
| `Tab` | Autocomplete commands and paths |
| `↑` / `↓` | Browse history |
| `→` / `End` | Accept the inline ghost suggestion |
| `Ctrl+R` | Reverse history search (again for older matches; `Enter` runs, `Tab` edits, `Esc` cancels) |
| `Ctrl+A` / `Ctrl+E` | Jump to start / end of line |
| `Ctrl+C` | Cancel the running command or clear the line |
| `Ctrl+L` / `Ctrl+U` | Clear the screen / clear the line |
| `Ctrl+K` | Command palette |
| `Ctrl+B` | Toggle the sidebar |
| `Alt+=` / `Alt+-` | Font size up / down |
| `F1` | Shortcuts reference |

---

## Virtual Filesystem

The virtual filesystem is an in-memory tree persisted under `foxterm:v1:fs` in `localStorage` (history, aliases, shell variables and preferences have their own `foxterm:v1:*` keys). Starter paths include:
- `/home/fox/README.md`, `/home/fox/.foxrc`
- `/home/fox/documents/` (`notes.txt`, `todo.md`, `fox-facts.txt`)
- `/home/fox/projects/` (`hello-world/`, `foxterm/`)
- `/home/fox/downloads/` (default destination for simulated `download` receipts)
- `/etc/` (`hostname`, `motd`, `os-release`)
- `/etc/mozkit/scripts/` (`web-dev.toml`, `python-dev.toml`, `git-essentials.toml`, `terminal-glowup.toml`, `data-science.toml`)

You can restore defaults anytime via `reset` or the **Reset** button in the Files sidebar (confirmation required).

---

## MoxyAI

`moxyai` is a fictional built-in assistant designed for fun and quick discoverability. It uses zero external APIs or real LLMs—instead it inspects FOXTERM's live command registry, matches common developer questions to local intent rules, adds natural response variations with a short thinking/typing indicator, and surfaces clickable command chips.

---

## MozKit Inspiration & Attribution

FOXTERM's `mozkit` module was designed after inspecting the official **MozKit** repository by the **[Mozilla Campus Club of SLIIT](https://sliitmozilla.org/)**:
- Repository: https://github.com/Mozilla-Campus-Club-of-SLIIT/mozkit
- License: **Mozilla Public License 2.0 (MPL-2.0)**

What FOXTERM learned and emulated from the real MozKit:
- Declarative TOML script format (`title`, `description`, and `[[action]]` blocks with `description`, `tool`, `arguments`) loaded dynamically from `/etc/mozkit/scripts`
- Keyboard-native navigation (`↑/k`, `↓/j`, `/`, `enter`, `esc`, `ctrl+c`) with a keybinding footer
- MozKit's `////` header decorators, `mozkit://तुर/0.1.0/` breadcrumb style, `#ff4b0c` accent palette, and signature 3× `ENTER` confirmation before running a script
- Line-numbered output viewport during simulated execution

The MozKit ASCII wordmark in `src/mozkit/logo.ts` is kept in its own MPL-2.0-licensed file with explicit attribution to Mozilla Campus Club of SLIIT; all FOXTERM engine, UI, and profile code is original.

---

## Known Limitations & Future Improvements

- **Limitations**:
  - Virtual filesystem storage is capped at 2 MB (and subject to browser `localStorage` quotas).
  - No real process execution, networking, or OS package installation (by design for safety).
  - One-off variable prefixes (`NAME=value command`), command substitution (`$(...)`) and `2>` stderr redirection are not supported; assign first with `NAME=value; command`.
  - Subset TOML parser supports the MozKit script schema (tables, arrays of tables, strings, numbers, booleans, arrays) rather than every TOML v1.0 date/inline-table edge case.
- **Future Improvements**:
  - IndexedDB storage adapter for larger virtual projects.
  - Multi-tab terminal panes and split views.

---

## License

FOXTERM is licensed under the **MIT License**.  
The MozKit ASCII wordmark in `src/mozkit/logo.ts` is reproduced under the **Mozilla Public License 2.0 (MPL-2.0)** with attribution to the [Mozilla Campus Club of SLIIT](https://github.com/Mozilla-Campus-Club-of-SLIIT/mozkit).
