/**
 * Built-in FOXTERM setup profiles, written in the same declarative TOML shape
 * used by SLIIT Mozilla's MozKit scripts (title, description, [[action]] with
 * description / tool / arguments). These are original example profiles.
 *
 * They are copied into the virtual filesystem at /etc/mozkit/scripts so users
 * can `cat` them, copy them, or write their own — just like MozKit lets you
 * bring external TOML scripts at runtime.
 */

export const MOZKIT_SCRIPT_DIR = '/etc/mozkit/scripts';

export const BUILTIN_PROFILE_FILES: Record<string, string> = {
  'web-dev.toml': `title = "Web Development"
description = "Node.js LTS, a package manager, a formatter and a fast dev server for modern frontend work."

# --- RUNTIME ---
[[action]]
description = "Install Node.js LTS via fnm (Fast Node Manager)"
tool = "install"
arguments = ["fnm", "nodejs-lts"]

[[action]]
description = "Enable pnpm through corepack"
tool = "run"
arguments = ["corepack", "enable", "pnpm"]

# --- EDITOR & QUALITY ---
[[action]]
description = "Install Visual Studio Code"
tool = "install"
arguments = ["vscode"]

[[action]]
description = "Configure Prettier + ESLint defaults"
tool = "configure"
arguments = ["prettier", "eslint"]

[[action]]
description = "Scaffold a Vite + TypeScript playground"
tool = "run"
arguments = ["pnpm", "create", "vite", "playground", "--template", "react-ts"]
`,

  'python-dev.toml': `title = "Python Development"
description = "A clean Python 3 toolchain with virtual environments, linting and notebooks."

[[action]]
description = "Install Python 3.13"
tool = "install"
arguments = ["python@3.13"]

[[action]]
description = "Install uv (fast Python package & venv manager)"
tool = "install"
arguments = ["uv"]

[[action]]
description = "Create a project virtual environment"
tool = "run"
arguments = ["uv", "venv", ".venv"]

[[action]]
description = "Install Ruff for linting and formatting"
tool = "install"
arguments = ["ruff"]

[[action]]
description = "Install JupyterLab for notebooks"
tool = "install"
arguments = ["jupyterlab"]
`,

  'git-essentials.toml': `title = "Git Essentials"
description = "Version control basics: Git, sensible global config, SSH keys and a friendlier diff."

[[action]]
description = "Install Git Version Control"
tool = "install"
arguments = ["git"]

[[action]]
description = "Set your global name and email"
tool = "configure"
arguments = ["git", "user.name", "user.email"]

[[action]]
description = "Use 'main' as the default branch"
tool = "configure"
arguments = ["git", "init.defaultBranch=main"]

[[action]]
description = "Generate an ed25519 SSH key for GitHub"
tool = "run"
arguments = ["ssh-keygen", "-t", "ed25519"]

[[action]]
description = "Install the GitHub CLI"
tool = "install"
arguments = ["gh"]
`,

  'terminal-glowup.toml': `title = "Terminal Glow-up"
description = "Make any shell feel premium: a fast prompt, fuzzy finding and modern core utilities."

[[action]]
description = "Install the Starship prompt"
tool = "install"
arguments = ["starship"]

[[action]]
description = "Install fzf for fuzzy history search"
tool = "install"
arguments = ["fzf"]

[[action]]
description = "Install ripgrep, bat and eza"
tool = "install"
arguments = ["ripgrep", "bat", "eza"]

[[action]]
description = "Install a Nerd Font for icons"
tool = "install"
arguments = ["font-jetbrains-mono-nerd"]
`,

  'data-science.toml': `title = "Data Science Toolkit"
description = "Numerical Python, dataframes and plotting for coursework and quick experiments."

[[action]]
description = "Install Python 3.13"
tool = "install"
arguments = ["python@3.13"]

[[action]]
description = "Install NumPy, pandas and Matplotlib"
tool = "install"
arguments = ["numpy", "pandas", "matplotlib"]

[[action]]
description = "Install scikit-learn"
tool = "install"
arguments = ["scikit-learn"]

[[action]]
description = "Register a Jupyter kernel"
tool = "run"
arguments = ["python", "-m", "ipykernel", "install", "--user"]
`,
};
