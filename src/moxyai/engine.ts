/**
 * MoxyAI — FOXTERM's built-in fictional terminal assistant.
 *
 * Completely offline and deterministic/local: no external AI model or API key.
 * Personality: friendly, concise, slightly witty fox mascot who is always
 * honest about being a local simulated assistant, while still genuinely
 * helpful with command explanations and contextual command suggestions.
 */
import type { CommandRegistry } from '../core/registry';
import { suggest } from '../core/suggest';

export interface MoxyReply {
  thinkingLabel: string;
  text: string;
  suggestions: string[];
}

export interface MoxyContext {
  registry: CommandRegistry;
  cwd: string;
  filesCount: number;
  commandsRun: number;
  random: () => number;
}

const THINKING_LABELS = [
  'MoxyAI is sniffing through its notes...',
  'MoxyAI is pretending to consult a neural network...',
  'MoxyAI is flipping through the FOXTERM manual...',
  'MoxyAI is chasing a bright idea...',
  'MoxyAI is warming up its local braincells...',
];

const GREETINGS = [
  'Hey there, human! I am MoxyAI — FOXTERM’s built-in simulated assistant. No cloud GPU here, just fast local TypeScript and good vibes. What are we building?',
  'Hello from the den! MoxyAI reporting for duty. Ask me to explain any command (`moxyai explain ls`), tell a joke, or suggest what to try next.',
  'Hi! MoxyAI here — 100% offline, 0% hallucinated API bills, and genuinely keen to help you explore FOXTERM.',
];

const JOKES = [
  'Why do programmers prefer dark mode? Because light attracts bugs — and foxes hunt best at dusk.',
  'A QA engineer walks into a bar. Orders 1 beer. Orders 0 beers. Orders 999999999 beers. Orders -1 beers. Orders a lizard. Everything works fine until a real user asks where the bathroom is.',
  'How do you comfort a JavaScript bug? You console it.',
  'Why did the shell command break up with the GUI? Too many clicks, not enough commitment.',
  'There are 10 kinds of people in this terminal: those who understand binary, and those who just ran `calc 2^8`.',
];

const CONVERSATIONAL_QUIPS = [
  'You’re absolutely right — and that’s not just my simulated charm talking.',
  'Interesting question... Let me consult my grand total of zero cloud parameters.',
  'That’s on me — I’m a local scriptable fox, not a massive language model, so I shine brightest when helping with FOXTERM commands!',
  'Bold thought! While I don’t have a real AI backend, I know every single command in this shell inside out.',
];

function pick<T>(items: readonly T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length) % items.length] as T;
}

interface IntentRule {
  pattern: RegExp;
  reply: (ctx: MoxyContext, prompt: string) => string;
  suggestions: string[];
}

const INTENT_RULES: IntentRule[] = [
  {
    pattern: /\b(create|make|new)\b.*\b(dir|folder|directory)\b|\bmkdir\b/i,
    reply: () => 'To create a new virtual folder, use `mkdir <name>`. Add `-p` to create nested folders in one go — e.g. `mkdir -p projects/demo/src`.',
    suggestions: ['mkdir sandbox', 'mkdir -p sandbox/nested', 'ls'],
  },
  {
    pattern: /\b(create|make|new|write|edit|nano|vim)\b.*\bfile\b|\btouch\b|\bedit\b|\bnano\b/i,
    reply: () => 'Use `edit filename.txt` (or `nano filename.txt`) to open the built-in interactive editor, `touch filename.txt` for an empty file, or `echo "hello" > filename.txt` for a one-liner.',
    suggestions: ['edit notes.txt', 'echo "hello fox" > hello.txt', 'cat hello.txt'],
  },
  {
    pattern: /\b(delete|remove|erase)\b|\brm\b|\brmdir\b/i,
    reply: () => 'Remove files with `rm <file>`, empty folders with `rmdir <dir>`, and non-empty folders with `rm -r <dir>`. Don’t worry — FOXTERM protects `/` and your current directory.',
    suggestions: ['help rm', 'help rmdir', 'ls -la'],
  },
  {
    pattern: /\b(copy|duplicate|move|rename)\b|\b(cp|mv)\b/i,
    reply: () => 'Use `cp <src> <dest>` to copy (with `-r` for folders) and `mv <src> <dest>` to move or rename virtual files.',
    suggestions: ['cp README.md README.bak', 'mv README.bak documents/', 'tree'],
  },
  {
    pattern: /\b(variables?|vars?|env|environment|export)\b.*\b(set|define|create|make|use)\b|\b(set|define|create|make|use)\b.*\b(variables?|vars?)\b/i,
    reply: () => 'Set a shell variable with `NAME=value` (or `set NAME=value`), read it back with `$NAME`, list everything with `set`, and remove it with `unset NAME`. Your variables are saved in this browser.',
    suggestions: ['GREETING="hello fox"', 'echo $GREETING', 'set'],
  },
  {
    pattern: /\b(sort|uniq|unique|duplicates?|count lines|pipe|pipes|pipeline)\b/i,
    reply: () => 'Pipes chain small tools together. Try `sort` to order lines, `uniq -c` to count repeats, and `head` to keep the top few — e.g. `history | sort | uniq -c | sort -rn | head -n 5` shows your favourite commands.',
    suggestions: ['history | sort | uniq -c | sort -rn | head -n 5', 'ls | sort -r', 'seq 10 | tail -n 3'],
  },
  {
    pattern: /\b(search|find|repeat)\b.*\bhistory\b|\bhistory\b.*\b(search|find)\b|ctrl\+?r\b/i,
    reply: () => 'Press Ctrl+R and start typing to search your history — press Ctrl+R again for older matches, Enter to run, Tab to edit first. You can also re-run with `!!` or `!n`.',
    suggestions: ['history 10', '!!', 'shortcuts'],
  },
  {
    pattern: /\b(list|show|see|find|search|files|folders)\b/i,
    reply: (ctx) => `You’re currently in \`${ctx.cwd}\` with ${ctx.filesCount} virtual files across the filesystem. Try \`ls -la\`, \`tree\`, or \`find . -name "*.md"\`.`,
    suggestions: ['ls -la', 'tree', 'find . -name "*.md"'],
  },
  {
    pattern: /\b(download|install|fetch|progress)\b/i,
    reply: () => 'Run `download fox.zip` (or any filename + `--size 25MB`) to watch the simulated transfer bar, speed and ETA. Hit Ctrl+C anytime to cancel.',
    suggestions: ['download fox.zip', 'download --size 32MB pack.tar.gz', 'ls ~/downloads'],
  },
  {
    pattern: /\b(mozkit|toml|setup|sliit|mozilla|profile)\b/i,
    reply: () => 'Run `mozkit` to open the keyboard-driven setup script selector inspired by SLIIT Mozilla’s MozKit! The declarative TOML scripts even live in `/etc/mozkit/scripts`.',
    suggestions: ['mozkit', 'mozkit list', 'cat /etc/mozkit/scripts/web-dev.toml'],
  },
  {
    pattern: /\b(theme|color|colour|dark|light|font)\b/i,
    reply: () => 'Switch themes anytime with `theme daylight`, `theme ember`, `theme midnight`, `theme forest`, or `theme mozkit` — or adjust text size with `fontsize 16`.',
    suggestions: ['theme', 'theme mozkit', 'theme toggle'],
  },
  {
    pattern: /\b(math|calc|calculate|add|multiply|equation)\b/i,
    reply: () => 'FOXTERM has a safe built-in calculator (zero `eval`). Try `calc "(12 + 8) * 3"` or `calc "sqrt(144) + 2^8"`.',
    suggestions: ['calc "2 + 2 * 10"', 'calc "sqrt(144) + 2^8"', 'help calc'],
  },
  {
    pattern: /\b(reset|restore|wipe|export|save|transcript)\b/i,
    reply: () => 'Your virtual files and history persist in localStorage. Use `export` to download a text transcript, or `reset` to restore the starter filesystem.',
    suggestions: ['export', 'reset', 'stats'],
  },
  {
    pattern: /\b(who are you|real ai|llm|gpt|gemini|claude|openai|model)\b/i,
    reply: () => 'Full honesty: I am NOT connected to a real AI model or cloud API! I am a handcrafted local assistant living right inside FOXTERM’s TypeScript bundle — fast, offline, and proud of it.',
    suggestions: ['moxyai about', 'moxyai suggest', 'neofetch'],
  },
  {
    pattern: /\b(thank|thanks|thx|awesome|cool|nice|good job)\b/i,
    reply: () => 'You’re very welcome! If you want a quick tour of everything else in here, try `demo` or `neofetch`.',
    suggestions: ['demo', 'neofetch', 'fortune'],
  },
];

export function generateMoxyReply(args: string[], ctx: MoxyContext): MoxyReply {
  const thinkingLabel = pick(THINKING_LABELS, ctx.random);
  const sub = (args[0] ?? '').toLowerCase();
  const rest = args.slice(1).join(' ').trim();
  const fullPrompt = args.join(' ').trim();

  if (!fullPrompt || sub === 'help') {
    return {
      thinkingLabel,
      text: [
        'MoxyAI — FOXTERM’s friendly offline assistant (simulated, no real AI API).',
        '',
        'Subcommands:',
        '  moxyai hello              — say hi',
        '  moxyai about              — learn how MoxyAI works',
        '  moxyai explain <command>  — plain-English guide to any command',
        '  moxyai suggest            — tailored ideas for what to try next',
        '  moxyai joke               — groan-worthy developer humor',
        '  moxyai <anything>         — ask a question in plain English',
      ].join('\n'),
      suggestions: ['moxyai hello', 'moxyai explain download', 'moxyai suggest', 'moxyai joke'],
    };
  }

  if (sub === 'hello' || sub === 'hi' || sub === 'hey') {
    return {
      thinkingLabel,
      text: pick(GREETINGS, ctx.random),
      suggestions: ['moxyai suggest', 'moxyai joke', 'neofetch'],
    };
  }

  if (sub === 'about') {
    return {
      thinkingLabel,
      text: [
        'I’m MoxyAI, FOXTERM’s fictional built-in terminal companion — crafted for the SLIIT Mozilla Custom Terminal challenge.',
        'Transparency note: I do NOT call any real AI model, LLM, or remote API. Every response is generated locally using command introspection, intent matching, and a dash of fox personality.',
      ].join('\n\n'),
      suggestions: ['moxyai explain mozkit', 'moxyai suggest', 'version'],
    };
  }

  if (sub === 'joke') {
    return {
      thinkingLabel,
      text: pick(JOKES, ctx.random),
      suggestions: ['moxyai joke', 'fortune', 'fox "hah!"'],
    };
  }

  if (sub === 'explain') {
    if (!rest) {
      return {
        thinkingLabel,
        text: 'Tell me which command to explain! For example: `moxyai explain ls` or `moxyai explain mozkit`.',
        suggestions: ['moxyai explain ls', 'moxyai explain download', 'moxyai explain mozkit'],
      };
    }
    const target = rest.split(/\s+/)[0] ?? '';
    const spec = ctx.registry.get(target);
    if (!spec) {
      const close = suggest(target, ctx.registry.names());
      return {
        thinkingLabel,
        text: close.length
          ? `I couldn’t find a command named \`${target}\`. Did you mean ${close.map((c) => `\`${c}\``).join(', ')}?`
          : `I don’t have a command called \`${target}\` in FOXTERM. Run \`help\` to browse all ${ctx.registry.size} commands.`,
        suggestions: close.length ? close.map((c) => `moxyai explain ${c}`) : ['help', 'moxyai suggest'],
      };
    }
    const lines = [
      `\`${spec.name}\` — ${spec.summary}.`,
      `Usage: ${spec.usage}`,
    ];
    if (spec.aliases?.length) lines.push(`Aliases: ${spec.aliases.join(', ')}`);
    if (spec.details?.length) lines.push('', ...spec.details.map((d) => `• ${d}`));
    if (spec.examples?.length) lines.push('', `Try it: ${spec.examples[0]}`);
    return {
      thinkingLabel,
      text: lines.join('\n'),
      suggestions: spec.examples?.slice(0, 3) ?? [`help ${spec.name}`],
    };
  }

  if (sub === 'suggest') {
    const tips =
      ctx.commandsRun < 3
        ? [
            'Since you just arrived, try exploring the virtual home directory, inspecting `neofetch`, and launching the MozKit setup selector.',
            ['neofetch', 'tree', 'download fox.zip', 'mozkit'],
          ] as const
        : [
            `You’re in \`${ctx.cwd}\` and have run ${ctx.commandsRun} commands so far. Here are a few fun things to try next — including pipes and safe math:`,
            ['ls -la | grep fox', 'calc "sqrt(144) + 2^8"', 'mozkit', 'theme mozkit'],
          ] as const;
    return {
      thinkingLabel,
      text: tips[0],
      suggestions: [...tips[1]],
    };
  }

  // Check if user mentioned a specific command name directly
  const words = fullPrompt.toLowerCase().replace(/[^a-z0-9\s_-]/g, ' ').split(/\s+/).filter(Boolean);
  for (const rule of INTENT_RULES) {
    if (rule.pattern.test(fullPrompt)) {
      return {
        thinkingLabel,
        text: rule.reply(ctx, fullPrompt),
        suggestions: rule.suggestions,
      };
    }
  }

  const mentionedCmd = words.find((w) => ctx.registry.get(w) && w !== 'moxyai');
  if (mentionedCmd) {
    const spec = ctx.registry.get(mentionedCmd);
    if (spec) {
      return {
        thinkingLabel,
        text: `Sounds like you’re asking about \`${spec.name}\`! ${spec.summary}. Usage: \`${spec.usage}\`.`,
        suggestions: [spec.examples?.[0] ?? spec.name, `moxyai explain ${spec.name}`, 'help'],
      };
    }
  }

  const quip = pick(CONVERSATIONAL_QUIPS, ctx.random);
  return {
    thinkingLabel,
    text: `${quip}\n\nYou asked: "${fullPrompt}". Try \`moxyai explain <command>\` for detailed command help, or click a suggestion below.`,
    suggestions: ['moxyai help', 'moxyai suggest', 'help', 'mozkit'],
  };
}
