import { describe, expect, it } from 'vitest';
import { createDefaultFs } from '../fs/defaultFs';
import { loadProfiles } from '../mozkit/loader';
import { createMozkitState, ENTER_PRESSES_REQUIRED, filterProfiles, mozkitReducer } from '../mozkit/machine';
import { MOZKIT_SCRIPT_DIR } from '../mozkit/profiles';
import { parseToml, TomlError } from '../mozkit/toml';
import { createTestShell } from './harness';

describe('MozKit TOML loader & keyboard state machine', () => {
  it('parses declarative MozKit TOML scripts and reports malformed TOML', () => {
    const parsed = parseToml(`
title = "Demo Pack"
description = "Starter tools"

[[action]]
description = "Install Git"
tool = "install"
arguments = ["git", "gh"]
`);
    expect(parsed.title).toBe('Demo Pack');
    expect(Array.isArray(parsed.action)).toBe(true);
    expect(() => parseToml('title = "unterminated')).toThrow(TomlError);
  });

  it('loads profiles live from /etc/mozkit/scripts including user-added TOML files', () => {
    const fs = createDefaultFs();
    const initial = loadProfiles(fs);
    expect(initial.profiles.map((p) => p.title)).toContain('Web Development');
    expect(initial.profiles.map((p) => p.title)).toContain('Python Development');
    expect(initial.profiles.map((p) => p.title)).toContain('Git Essentials');

    // Add a custom TOML profile into virtual FS
    fs.writeFile(
      `${MOZKIT_SCRIPT_DIR}/rust-dev.toml`,
      `title = "Rust Starter"\ndescription = "Cargo and rustup"\n[[action]]\ndescription = "Install rustup"\ntool = "install"\narguments = ["rustup"]\n`,
    );
    const updated = loadProfiles(fs);
    expect(updated.profiles.some((p) => p.title === 'Rust Starter')).toBe(true);

    // Invalid script produces a friendly warning rather than crashing
    fs.writeFile(`${MOZKIT_SCRIPT_DIR}/broken.toml`, 'title = "Missing description"');
    const withBroken = loadProfiles(fs);
    expect(withBroken.warnings.length).toBeGreaterThan(0);
  });

  it('navigates list with arrows/jk, searches with /, confirms with 3x Enter, ticks to summary, and handles Esc', () => {
    const { profiles } = loadProfiles(createDefaultFs());
    let s = createMozkitState(profiles);
    expect(s.screen).toBe('list');
    expect(s.index).toBe(0);

    // ArrowDown and vim j/k
    s = mozkitReducer(s, { type: 'key', key: 'ArrowDown' });
    expect(s.index).toBe(1);
    s = mozkitReducer(s, { type: 'key', key: 'j' });
    expect(s.index).toBe(2);
    s = mozkitReducer(s, { type: 'key', key: 'k' });
    expect(s.index).toBe(1);

    // Search with /
    s = mozkitReducer(s, { type: 'key', key: '/' });
    for (const ch of 'python dev') s = mozkitReducer(s, { type: 'key', key: ch });
    expect(filterProfiles(s.profiles, s.query)).toHaveLength(1);
    s = mozkitReducer(s, { type: 'key', key: 'Enter' }); // exit search mode
    s = mozkitReducer(s, { type: 'key', key: 'Enter' }); // select Python Development
    expect(s.screen).toBe('confirm');

    // Escape goes back to list
    s = mozkitReducer(s, { type: 'key', key: 'Escape' });
    expect(s.screen).toBe('list');

    // Select again and press Enter 3 times like MozKit
    s = mozkitReducer(s, { type: 'key', key: 'Enter' });
    expect(s.screen).toBe('confirm');
    for (let i = 1; i < ENTER_PRESSES_REQUIRED; i++) {
      s = mozkitReducer(s, { type: 'key', key: 'Enter' });
      expect(s.screen).toBe('confirm');
      expect(s.enterCount).toBe(i);
    }
    s = mozkitReducer(s, { type: 'key', key: 'Enter' });
    expect(s.screen).toBe('running');

    // Advance simulated actions to completion summary
    const total = s.profiles.find((p) => p.id === s.profileId)?.actions.length ?? 0;
    for (let i = 0; i < total; i++) s = mozkitReducer(s, { type: 'tick' });
    expect(s.screen).toBe('summary');
    expect(s.step).toBe(total);

    // Press q to finish cleanly
    s = mozkitReducer(s, { type: 'key', key: 'q' });
    expect(s.screen).toBe('closed');
    expect(s.result?.outcome).toBe('completed');
  });

  it('supports mozkit list, show and about CLI subcommands', async () => {
    const t = createTestShell();
    expect((await t.run('mozkit list')).output).toContain('Web Development');
    expect((await t.run('mozkit show web-dev')).output).toContain('[[action]]');
    const about = await t.run('mozkit about');
    expect(about.output).toContain('Mozilla Campus Club of SLIIT');
    expect(about.output).toContain('github.com/Mozilla-Campus-Club-of-SLIIT/mozkit');
  });
});
