import { CommandRegistry } from '../core/registry';
import { calc } from './calc';
import { download } from './download';
import { edit } from './edit';
import { essentialCommands } from './essentials';
import { fileCommands } from './files';
import { moxyai } from './moxyai';
import { mozkit } from './mozkit';
import { systemCommands } from './system';
import { shellUtilCommands } from './shellutils';
import { textCommands } from './text';

export function createRegistry(): CommandRegistry {
  return new CommandRegistry().register(
    ...essentialCommands,
    ...fileCommands,
    ...textCommands,
    calc,
    download,
    edit,
    moxyai,
    mozkit,
    ...systemCommands,
    ...shellUtilCommands,
  );
}
