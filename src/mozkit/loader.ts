/**
 * Loads MozKit-style setup profiles from the virtual filesystem.
 * Mirrors MozKit's behaviour of reading every `*.toml` script, validating the
 * title / description / actions and sorting the list by title.
 */
import type { MozkitAction, MozkitProfile } from '../core/types';
import type { VirtualFS } from '../fs/vfs';
import { BUILTIN_PROFILE_FILES, MOZKIT_SCRIPT_DIR } from './profiles';
import { parseToml, TomlError, type TomlTable } from './toml';

export class MozkitScriptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MozkitScriptError';
  }
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export function profileFromToml(toml: string, source: string): MozkitProfile {
  let data: TomlTable;
  try {
    data = parseToml(toml);
  } catch (error) {
    const detail = error instanceof TomlError ? error.message : String(error);
    throw new MozkitScriptError(
      `Yikes! MozKit tripped over '${source}'. Moxy, that TOML is not quite right — ${detail}`,
    );
  }

  const title = asString(data.title);
  const description = asString(data.description);
  if (!title || !description) {
    throw new MozkitScriptError(
      `Oh no! '${source}' is missing a title or description. Moxy, this script is still raw!`,
    );
  }

  const rawActions = data.action;
  if (!Array.isArray(rawActions) || rawActions.length === 0) {
    throw new MozkitScriptError(`'${source}' has no [[action]] entries — nothing for MozKit to do.`);
  }

  const actions: MozkitAction[] = rawActions.map((raw, index) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new MozkitScriptError(`'${source}': action #${index + 1} is not a table.`);
    }
    const desc = asString(raw.description);
    const tool = asString(raw.tool);
    const args = raw.arguments;
    if (!desc || !tool) {
      throw new MozkitScriptError(`'${source}': action #${index + 1} needs a description and a tool.`);
    }
    if (!Array.isArray(args) || !args.every((a): a is string => typeof a === 'string')) {
      throw new MozkitScriptError(`'${source}': action #${index + 1} arguments must be a list of strings.`);
    }
    return { description: desc, tool, arguments: args };
  });

  const file = source.split('/').pop() ?? source;
  const id = file.replace(/\.toml$/i, '');
  return { id, title, description, actions, source, toml };
}

export interface LoadedProfiles {
  profiles: MozkitProfile[];
  warnings: string[];
}

function sortProfiles(profiles: MozkitProfile[]): MozkitProfile[] {
  return [...profiles].sort((a, b) => {
    const x = a.title.toLowerCase();
    const y = b.title.toLowerCase();
    if (x === y) return a.title < b.title ? -1 : 1;
    return x < y ? -1 : 1;
  });
}

export function builtinProfiles(): MozkitProfile[] {
  return sortProfiles(
    Object.entries(BUILTIN_PROFILE_FILES).map(([file, toml]) => profileFromToml(toml, `${MOZKIT_SCRIPT_DIR}/${file}`)),
  );
}

/** Read every *.toml script from /etc/mozkit/scripts (falls back to built-ins). */
export function loadProfiles(fs: VirtualFS): LoadedProfiles {
  const warnings: string[] = [];
  if (!fs.isDir(MOZKIT_SCRIPT_DIR)) {
    return {
      profiles: builtinProfiles(),
      warnings: [`${MOZKIT_SCRIPT_DIR} is missing — using built-in profiles. Run 'reset' to restore it.`],
    };
  }
  const profiles: MozkitProfile[] = [];
  for (const entry of fs.readdir(MOZKIT_SCRIPT_DIR)) {
    if (entry.node.type !== 'file' || !entry.name.toLowerCase().endsWith('.toml')) continue;
    try {
      profiles.push(profileFromToml(entry.node.content, entry.path));
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (profiles.length === 0) {
    warnings.push('No valid scripts found — using built-in profiles.');
    return { profiles: builtinProfiles(), warnings };
  }
  return { profiles: sortProfiles(profiles), warnings };
}
