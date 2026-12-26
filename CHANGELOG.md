# Changelog

## 1.1.0 — 2026-12-26

### Added
- **Shell variables:** `NAME=value` assignment, `$NAME` / `${NAME}` expansion, and `set`, `unset` and `export NAME=value`. User variables persist in `localStorage` (`foxterm:v1:vars`). Shell-owned variables (`HOME`, `PWD`, `USER`, ...) are read-only.
- **Input redirection:** `command < file`.
- **Text commands:** `sort` (`-r -n -u -f`), `uniq` (`-c -d -u -i`), `cut` (`-d -f -c`), `tr` (`-d -s`, ranges), `rev`, `nl` (`-a`), `tee` (`-a`), `seq` (`-s`, steps, decimals), `base64` (`-d`, UTF-8 safe).
- **Shell utilities:** `which`, `true`, `false`, `sleep` (cancellable with Ctrl+C, max 60s).
- **Prompt:** `Ctrl+R` reverse history search with match highlighting and counter; `Ctrl+A` / `Ctrl+E` line navigation; a "Search" key on the mobile touch strip.
- New **Shell & variables** help category, MoxyAI answers for variables, pipes and history search, and updated shortcut references.
- 21 new tests (45 total), including a UI test for `Ctrl+R`.

### Changed
- Each pipeline in a `;` / `&&` / `||` list is now expanded just before it runs, so `cd docs; echo $PWD`, `false; echo $?` and `A=1; echo $A` behave as in sh. The whole line is still syntax-checked before anything runs.
- The shortcuts dialog scrolls when the window is short (e.g. the 960×600 itch.io embed).

## 1.0.0 — 2026-12-04

- First release for the SLIIT Mozilla Custom Terminal challenge.
