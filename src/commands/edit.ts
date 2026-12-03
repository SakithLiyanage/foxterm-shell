import { UsageError } from '../core/flags';
import { formatBytes } from '../core/format';
import { cmd, span } from '../core/output';
import type { CommandSpec } from '../core/registry';
import type { EditorResult, EditorWidget } from '../core/types';
import { dirname, prettyPath } from '../fs/path';
import { MOZKIT_SCRIPT_DIR } from '../mozkit/profiles';

export const edit: CommandSpec = {
  name: 'edit',
  aliases: ['nano', 'vi', 'vim', 'write'],
  category: 'files',
  summary: 'Create or edit a virtual file interactively (Ctrl+S to save, Esc to cancel)',
  usage: 'edit <file>',
  details: [
    'Opens an embedded editor directly inside the terminal.',
    'Save with Ctrl+S or the Save button; exit without saving using Esc or Ctrl+X.',
    `Try editing a .toml file inside ${MOZKIT_SCRIPT_DIR} to customize \`mozkit\` profiles live!`,
  ],
  examples: ['edit notes.txt', 'nano documents/todo.md', 'edit /etc/mozkit/scripts/custom.toml'],
  completion: 'path',
  async run(ctx) {
    const target = ctx.args[0];
    if (!target) throw new UsageError('missing file path (try: edit notes.txt)');

    const abs = ctx.resolve(target);
    const parent = dirname(abs);
    if (!ctx.fs.isDir(parent)) {
      ctx.out.error(`edit: ${target}: Parent directory does not exist`);
      return 1;
    }
    if (ctx.fs.isDir(abs)) {
      ctx.out.error(`edit: ${target}: Is a directory`);
      return 1;
    }

    const exists = ctx.fs.isFile(abs);
    const initialContent = exists ? ctx.fs.readFile(abs) : '';
    const displayPath = prettyPath(abs, ctx.shell.home);

    if (ctx.captured) {
      ctx.out.print(initialContent);
      return;
    }

    const widget: EditorWidget = {
      type: 'editor',
      path: abs,
      displayPath,
      initialContent,
      isNew: !exists,
    };

    const { handle, result } = ctx.out.interactive<EditorWidget, EditorResult>(widget);
    const outcome = await result;
    const finished: EditorResult = outcome ?? {
      saved: false,
      content: initialContent,
      bytes: 0,
      lines: 0,
    };

    if (finished.saved) {
      try {
        ctx.fs.writeFile(abs, finished.content);
        ctx.shell.notifyFsChanged();
        handle.update({ ...widget, finished }, { active: false });
        ctx.out.line(
          span('✓ ', 'success', { bold: true }),
          'Saved ',
          cmd(`cat ${displayPath}`, displayPath),
          span(` (${finished.lines} lines, ${formatBytes(finished.bytes)})`, 'muted'),
        );
        if (abs.startsWith(`${MOZKIT_SCRIPT_DIR}/`) && abs.endsWith('.toml')) {
          ctx.out.line(span('Tip: run ', 'muted'), cmd('mozkit'), span(' to see your updated MozKit TOML profile live!', 'muted'));
        }
      } catch (err) {
        handle.update({ ...widget, finished: { ...finished, saved: false } }, { active: false });
        ctx.out.error(`edit: failed to save '${target}': ${err instanceof Error ? err.message : String(err)}`);
        return 1;
      }
    } else {
      handle.update({ ...widget, finished }, { active: false });
      ctx.out.line(span(`Closed ${displayPath} without saving.`, 'muted'));
    }
  },
};
