/** Starter virtual filesystem for a fresh FOXTERM session. */
import { BUILTIN_PROFILE_FILES, MOZKIT_SCRIPT_DIR } from '../mozkit/profiles';
import { VirtualFS } from './vfs';

export const HOME = '/home/fox';
export const USER = 'fox';
export const HOSTNAME = 'foxterm';

const FILES: Record<string, string> = {
  '/home/fox/README.md': `# Welcome to FOXTERM 🦊

A smarter little terminal — everything here lives in a *virtual* filesystem
inside your browser. Nothing touches your real computer.

Try:
  ls -la            list everything (including hidden files)
  tree              see the whole home directory
  cat documents/todo.md
  download fox.zip  watch a (simulated) download
  moxyai hello      say hi to your assistant
  mozkit            open the MozKit-inspired setup selector

Your changes are saved automatically. Run \`reset\` to restore this layout.
`,
  '/home/fox/.foxrc': `# FOXTERM runtime config (virtual)
export EDITOR=nano
export PROMPT_STYLE=fox
alias ll='ls -l'
alias la='ls -la'
`,
  '/home/fox/documents/notes.txt': `Meeting notes — SLIIT Mozilla monthly challenge
------------------------------------------------
* Theme: Custom Terminal
* Must have: ls, mkdir, touch, cat, download, help, clear, history, echo, date
* Bonus: moxyai + a MozKit touch
* Remember: judges care about effort and learning!
`,
  '/home/fox/documents/todo.md': `# TODO

- [x] Build a parser that understands "quoted arguments"
- [x] Virtual filesystem with persistence
- [ ] Teach MoxyAI a better joke
- [ ] Explore every MozKit profile (run \`mozkit\`)
- [ ] Find the easter eggs 🥚
`,
  '/home/fox/documents/fox-facts.txt': `Fox facts
=========
1. A group of foxes is called a "skulk" or a "leash".
2. Red foxes can hear a watch ticking from 40 metres away.
3. Foxes use the Earth's magnetic field to aim their pounces.
4. Arctic foxes change coat colour with the seasons.
5. The Firefox logo is actually a red panda... or is it? 🦊
`,
  '/home/fox/projects/hello-world/hello.py': `def greet(name: str) -> str:
    return f"Hello, {name}! Welcome to FOXTERM."


if __name__ == "__main__":
    print(greet("fox"))
`,
  '/home/fox/projects/hello-world/README.md': `# hello-world

A tiny Python script. FOXTERM cannot run it (no real code execution —
safety first!) but you can \`cat\` it, copy it and move it around.
`,
  '/home/fox/projects/foxterm/package.json': `{
  "name": "foxterm",
  "version": "1.0.0",
  "description": "A smarter little terminal",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest run"
  }
}
`,
  '/home/fox/projects/foxterm/src/main.ts': `// The real FOXTERM is written in React + TypeScript.
// This file is a tiny virtual souvenir.
export const tagline = 'A smarter little terminal';
console.log(\`🦊 FOXTERM — \${tagline}\`);
`,
  '/etc/hostname': 'foxterm\n',
  '/etc/motd': `Welcome to FOXTERM — a smarter little terminal.
Type 'help' to see what this fox can do.
`,
  '/etc/os-release': `NAME="FoxOS"
PRETTY_NAME="FoxOS 1.0 (Ember)"
ID=foxos
VERSION_ID="1.0"
HOME_URL="https://itch.io/jam/custom-terminal-monthly-themed-challenge-sliitmozilla"
`,
  '/etc/mozkit/README': `MozKit-style setup scripts live in ./scripts as declarative TOML.

Each script has a title, a description and one or more [[action]] tables
(description, tool, arguments) — the same shape used by SLIIT Mozilla's MozKit:
https://github.com/Mozilla-Campus-Club-of-SLIIT/mozkit

Add your own .toml file here and it will appear in \`mozkit\`.
Everything is simulated: FOXTERM never installs software.
`,
  '/tmp/.keep': '',
};

const DIRECTORIES = ['/home/fox/downloads', '/home/fox/projects', '/home/fox/documents', '/tmp', '/etc/mozkit/scripts'];

/** Fixed timestamp for starter files so listings look intentional. */
export const STARTER_TIMESTAMP = Date.UTC(2026, 11, 1, 6, 30, 0);

export function createDefaultFs(clock: () => number = () => Date.now()): VirtualFS {
  let stamping = true;
  const fs = new VirtualFS(undefined, () => (stamping ? STARTER_TIMESTAMP : clock()));
  for (const dir of DIRECTORIES) fs.mkdir(dir, { parents: true });
  for (const [path, content] of Object.entries(FILES)) {
    fs.mkdir(path.slice(0, path.lastIndexOf('/')) || '/', { parents: true });
    fs.writeFile(path, content);
  }
  for (const [file, content] of Object.entries(BUILTIN_PROFILE_FILES)) {
    fs.writeFile(`${MOZKIT_SCRIPT_DIR}/${file}`, content);
  }
  // Re-hydrate with the live clock so future edits get real timestamps.
  stamping = false;
  return VirtualFS.fromJSON(fs.toJSON(), clock);
}
