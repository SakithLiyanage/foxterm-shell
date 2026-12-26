import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { createTerminalStore, useTerminalStore } from '../state/store';

describe('FOXTERM full UI user journey', () => {
  beforeEach(() => {
    localStorage.clear();
    useTerminalStore.getState().confirmFsReset();
    useTerminalStore.getState().resumeSession();
    useTerminalStore.getState().setTheme('ember');
  });

  afterEach(() => {
    cleanup();
  });

  it('covers welcome screen, neofetch, virtual FS persistence across reload, MoxyAI, MozKit 3x Enter flow, light theme and reset modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Welcome screen renders
    expect(screen.getByLabelText(/FOXTERM Welcome/i)).toBeInTheDocument();

    const input = screen.getByLabelText('Terminal command input');

    // 2. Run neofetch
    await user.type(input, 'neofetch{Enter}');
    await waitFor(() => {
      expect(screen.getByText(/FoxOS 1\.1\.0/i)).toBeInTheDocument();
    });

    // 3. Create dir + file and verify cat
    await user.type(input, 'mkdir demo-dir && echo "persisted note" > demo-dir/hello.txt && cat demo-dir/hello.txt{Enter}');
    await waitFor(() => {
      expect(screen.getByText('persisted note')).toBeInTheDocument();
    });

    // 4. Verify reload persistence via fresh store reading localStorage
    const reloadedStore = createTerminalStore();
    expect(reloadedStore.getState().shell.fs.readFile('/home/fox/demo-dir/hello.txt')).toContain('persisted note');
    expect(reloadedStore.getState().history.some((h) => h.includes('persisted note'))).toBe(true);

    // 5. Talk to MoxyAI
    await user.type(input, 'moxyai hello{Enter}');
    await waitFor(
      () => {
        expect(screen.getByRole('region', { name: /MoxyAI response/i })).toBeInTheDocument();
        expect(screen.getByText(/Try next:/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // 6. Launch MozKit and navigate via keyboard (ArrowDown -> Enter -> 3x Enter -> completion -> q)
    await user.type(input, 'mozkit{Enter}');
    await waitFor(() => {
      expect(screen.getByRole('region', { name: /MozKit interactive setup selector/i })).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.getByText(/Press ENTER 3 times to continue/i)).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(
      () => {
        expect(screen.getByText(/steps simulated cleanly/i)).toBeInTheDocument();
      },
      { timeout: 6000 },
    );

    fireEvent.keyDown(window, { key: 'q' });
    await waitFor(() => {
      expect(screen.getByText(/MozKit simulation finished:/i)).toBeInTheDocument();
    });

    // 7. Command Palette (Ctrl+K) switches theme via keyboard
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /FOXTERM Command Palette/i })).toBeInTheDocument();
    });
    const paletteSearch = screen.getByLabelText(/Search commands and actions/i);
    await user.type(paletteSearch, 'daylight');
    fireEvent.keyDown(window, { key: 'Enter' });
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('daylight');
    });

    // 8. Interactive editor (edit / nano) creating a live custom MozKit TOML profile
    await user.type(screen.getByLabelText('Terminal command input'), 'nano /etc/mozkit/scripts/rust-dev.toml{Enter}');
    await waitFor(() => {
      expect(screen.getByRole('region', { name: /FOXTERM editor for \/etc\/mozkit\/scripts\/rust-dev\.toml/i })).toBeInTheDocument();
    });
    const editor = screen.getByLabelText(/Edit content of \/etc\/mozkit\/scripts\/rust-dev\.toml/i);
    fireEvent.change(editor, {
      target: {
        value: 'title = "Rust Starter"\ndescription = "Cargo and rustup"\n[[action]]\ndescription = "Install rustup"\ntool = "install"\narguments = ["rustup"]\n',
      },
    });
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByText(/updated MozKit TOML profile live/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Terminal command input'), 'mozkit list{Enter}');
    await waitFor(() => {
      expect(screen.getByText('Rust Starter')).toBeInTheDocument();
    });

    // 9. Reset confirmation modal
    await user.type(screen.getByLabelText('Terminal command input'), 'reset{Enter}');
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Restore defaults/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(useTerminalStore.getState().shell.fs.exists('/home/fox/demo-dir')).toBe(false);
    });
  }, 15000);
  it('searches history with Ctrl+R and runs the match on Enter', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByLabelText('Terminal command input') as HTMLInputElement;

    await user.type(input, 'echo first-entry{Enter}');
    await user.type(input, 'echo second-entry{Enter}');
    await waitFor(() => expect(screen.getAllByText('second-entry').length).toBeGreaterThan(0));

    fireEvent.keyDown(input, { key: 'r', ctrlKey: true });
    const status = await screen.findByRole('status', { name: /Reverse history search/i });
    await user.type(input, 'first');
    await waitFor(() => expect(status.textContent).toContain('echo first-entry'));

    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.queryByRole('status', { name: /Reverse history search/i })).not.toBeInTheDocument();
      expect(screen.getAllByText('first-entry').length).toBeGreaterThan(1);
    });
    expect(input.value).toBe('');

    // Esc cancels and restores the draft; Tab accepts the match for editing
    await user.type(input, 'draft');
    fireEvent.keyDown(input, { key: 'r', ctrlKey: true });
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(input.value).toBe('draft'));
    await user.clear(input);
    fireEvent.keyDown(input, { key: 'r', ctrlKey: true });
    await user.type(input, 'second');
    fireEvent.keyDown(input, { key: 'Tab' });
    await waitFor(() => expect(input.value).toBe('echo second-entry'));
  }, 10000);
});
