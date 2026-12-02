/**
 * Shared FOXTERM core types. The core layer is UI-agnostic: it never imports
 * React, Zustand or the DOM, which keeps it fully unit-testable.
 */

/** Semantic colour roles. The UI maps them to theme CSS variables. */
export type Tone =
  | 'default'
  | 'muted'
  | 'accent'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'dir'
  | 'file'
  | 'exec'
  | 'string'
  | 'number'
  | 'keyword'
  | 'mozkit';

/** A styled run of text. `command` makes it a clickable command chip. */
export interface Span {
  text: string;
  tone?: Tone;
  bold?: boolean;
  /** When set, clicking the span runs (or inserts) this command. */
  command?: string;
  /** External link (always opened with rel="noopener noreferrer"). */
  href?: string;
}

export type Line = Span[];

export type ProgressStatus = 'running' | 'done' | 'cancelled' | 'error';

export interface ProgressWidget {
  type: 'progress';
  filename: string;
  source: string;
  destination: string;
  totalBytes: number;
  receivedBytes: number;
  speedBps: number;
  etaSeconds: number;
  status: ProgressStatus;
}

export type MoxyStatus = 'thinking' | 'typing' | 'done' | 'cancelled';

export interface MoxyWidget {
  type: 'moxy';
  status: MoxyStatus;
  thinkingLabel: string;
  /** Full reply. The UI reveals `visibleChars` characters of it. */
  text: string;
  visibleChars: number;
  suggestions: string[];
}

export interface MozkitAction {
  description: string;
  tool: string;
  arguments: string[];
}

export interface MozkitProfile {
  id: string;
  title: string;
  description: string;
  actions: MozkitAction[];
  /** Virtual path of the TOML script the profile was loaded from. */
  source: string;
  toml: string;
}

export interface MozkitWidget {
  type: 'mozkit';
  profiles: MozkitProfile[];
  warnings: string[];
  initialProfileId?: string;
  /** Set when the session ends so the widget renders a static summary. */
  finished?: MozkitResult;
}

export interface MozkitResult {
  outcome: 'completed' | 'quit' | 'cancelled';
  profileId?: string;
  profileTitle?: string;
  stepsCompleted: number;
  stepsTotal: number;
}

export interface BannerWidget {
  type: 'banner';
  version: string;
}

export interface EditorWidget {
  type: 'editor';
  path: string;
  displayPath: string;
  initialContent: string;
  isNew: boolean;
  finished?: EditorResult;
}

export interface EditorResult {
  saved: boolean;
  content: string;
  bytes: number;
  lines: number;
}

export type WidgetData = ProgressWidget | MoxyWidget | MozkitWidget | BannerWidget | EditorWidget;

export interface CommandEchoBlock {
  id: string;
  kind: 'command';
  user: string;
  host: string;
  cwd: string;
  input: string;
  timestamp: number;
  exitCode?: number;
  durationMs?: number;
}

export interface TextBlock {
  id: string;
  kind: 'text';
  lines: Line[];
}

export interface WidgetBlock {
  id: string;
  kind: 'widget';
  widget: WidgetData;
  /** Interactive widgets capture the keyboard while active. */
  interactive?: boolean;
  active?: boolean;
}

export type OutputBlock = CommandEchoBlock | TextBlock | WidgetBlock;

/** Distributive Omit so each union member keeps its own fields. */
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type NewOutputBlock = DistributiveOmit<OutputBlock, 'id'>;

export interface ThemeInfo {
  id: string;
  name: string;
  mode: 'dark' | 'light';
  description: string;
}

/**
 * Capabilities the shell needs from whoever renders it (the React app in
 * production, an in-memory fake in tests).
 */
export interface ShellHost {
  append(block: NewOutputBlock): string;
  appendLines(blockId: string, lines: Line[]): void;
  patchWidget(blockId: string, widget: WidgetData, extra?: Partial<Pick<WidgetBlock, 'active'>>): void;
  patchCommand(blockId: string, patch: Partial<Pick<CommandEchoBlock, 'exitCode' | 'durationMs'>>): void;
  clear(): void;
  ui: UiBridge;
}

export interface UiBridge {
  listThemes(): ThemeInfo[];
  getTheme(): string;
  setTheme(id: string): boolean;
  getFontSize(): number;
  setFontSize(px: number): void;
  endSession(): void;
  exportTranscript(): string | null;
  requestFsReset(): void;
  startDemo(): void;
  toggleSidebar(open?: boolean): void;
}
