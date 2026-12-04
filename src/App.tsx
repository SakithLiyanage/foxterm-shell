import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { ResetFsModal, ShortcutsModal } from './components/Dialogs';
import { AmbientBackground } from './components/fx/AmbientBackground';
import { BootSequence } from './components/fx/BootSequence';
import { FoxConfetti, useKonami } from './components/fx/FoxConfetti';
import { ToastStack } from './components/fx/ToastStack';
import { OutputView } from './components/OutputView';
import { PromptInput, type PromptInputHandle } from './components/PromptInput';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { WelcomeCard } from './components/WelcomeCard';
import { useTerminalStore } from './state/store';
import { THEMES } from './state/themes';
import { APP_VERSION } from './version';

export function App() {
  const shell = useTerminalStore((s) => s.shell);
  const blocks = useTerminalStore((s) => s.blocks);
  const cwd = useTerminalStore((s) => s.cwd);
  const history = useTerminalStore((s) => s.history);
  const running = useTerminalStore((s) => s.running);
  const demoRunning = useTerminalStore((s) => s.demoRunning);
  const sessionEnded = useTerminalStore((s) => s.sessionEnded);
  const maximized = useTerminalStore((s) => s.maximized);
  const fsVersion = useTerminalStore((s) => s.fsVersion);
  const statsVersion = useTerminalStore((s) => s.statsVersion);
  const theme = useTerminalStore((s) => s.theme);
  const fontSize = useTerminalStore((s) => s.fontSize);
  const sidebarOpen = useTerminalStore((s) => s.sidebarOpen);
  const sidebarTab = useTerminalStore((s) => s.sidebarTab);
  const motionPref = useTerminalStore((s) => s.motion);
  const resetModalOpen = useTerminalStore((s) => s.resetModalOpen);
  const shortcutsModalOpen = useTerminalStore((s) => s.shortcutsModalOpen);
  const paletteOpen = useTerminalStore((s) => s.paletteOpen);
  const toasts = useTerminalStore((s) => s.toasts);
  const booting = useTerminalStore((s) => s.booting);
  const draftInput = useTerminalStore((s) => s.draftInput);

  const runCommand = useTerminalStore((s) => s.runCommand);
  const cancelRunning = useTerminalStore((s) => s.cancelRunning);
  const clearOutput = useTerminalStore((s) => s.clearOutput);
  const resumeSession = useTerminalStore((s) => s.resumeSession);
  const setTheme = useTerminalStore((s) => s.setTheme);
  const setFontSize = useTerminalStore((s) => s.setFontSize);
  const toggleSidebar = useTerminalStore((s) => s.toggleSidebar);
  const setSidebarTab = useTerminalStore((s) => s.setSidebarTab);
  const toggleMaximized = useTerminalStore((s) => s.toggleMaximized);
  const setMotion = useTerminalStore((s) => s.setMotion);
  const openResetModal = useTerminalStore((s) => s.openResetModal);
  const closeResetModal = useTerminalStore((s) => s.closeResetModal);
  const confirmFsReset = useTerminalStore((s) => s.confirmFsReset);
  const openShortcutsModal = useTerminalStore((s) => s.openShortcutsModal);
  const closeShortcutsModal = useTerminalStore((s) => s.closeShortcutsModal);
  const setPaletteOpen = useTerminalStore((s) => s.setPaletteOpen);
  const pushToast = useTerminalStore((s) => s.pushToast);
  const dismissToast = useTerminalStore((s) => s.dismissToast);
  const finishBoot = useTerminalStore((s) => s.finishBoot);
  const exportTranscript = useTerminalStore((s) => s.exportTranscript);
  const startDemo = useTerminalStore((s) => s.startDemo);
  const stopDemo = useTerminalStore((s) => s.stopDemo);
  const setDraftInput = useTerminalStore((s) => s.setDraftInput);
  const resolveInteractive = useTerminalStore((s) => s.resolveInteractive);

  const [confettiId, setConfettiId] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<PromptInputHandle>(null);
  const windowRef = useRef<HTMLDivElement>(null);

  const hasActiveInteractive = blocks.some((b) => b.kind === 'widget' && b.interactive && b.active);

  useKonami(
    useCallback(() => {
      setConfettiId((n) => n + 1);
      pushToast({ tone: 'success', title: 'Super Fox Mode!', description: 'Konami code easter egg triggered.' });
    }, [pushToast]),
  );

  // Sync theme and motion preference attributes to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-motion', motionPref);
  }, [motionPref]);

  // Keep viewport scrolled to bottom on new output
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [blocks]);

  // Refocus prompt when interactive overlays finish
  useEffect(() => {
    if (!hasActiveInteractive && !resetModalOpen && !shortcutsModalOpen && !paletteOpen && !sessionEnded && !booting) {
      promptRef.current?.focus();
    }
  }, [hasActiveInteractive, resetModalOpen, shortcutsModalOpen, paletteOpen, sessionEnded, booting]);

  // Global hotkeys (Ctrl+K palette, F1 shortcuts, Esc stops demo, Ctrl+C cancels running command)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(!paletteOpen);
        return;
      }
      if (event.key === 'F1') {
        event.preventDefault();
        if (shortcutsModalOpen) closeShortcutsModal();
        else openShortcutsModal();
        return;
      }
      if (event.key === 'Escape' && demoRunning && !hasActiveInteractive) {
        event.preventDefault();
        stopDemo();
        return;
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'c' && running && !hasActiveInteractive) {
        const selection = window.getSelection()?.toString();
        if (!selection) {
          event.preventDefault();
          cancelRunning();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    paletteOpen,
    setPaletteOpen,
    shortcutsModalOpen,
    closeShortcutsModal,
    openShortcutsModal,
    demoRunning,
    stopDemo,
    running,
    hasActiveInteractive,
    cancelRunning,
  ]);

  const handleRun = useCallback(
    (command: string) => {
      void runCommand(command).then(() => promptRef.current?.focus());
    },
    [runCommand],
  );

  const handleToggleThemeMode = useCallback(() => {
    const mode = THEMES.find((t) => t.id === theme)?.mode;
    setTheme(mode === 'light' ? 'ember' : 'daylight');
  }, [theme, setTheme]);

  const handleAdjustFontSize = useCallback(
    (delta: number) => setFontSize(fontSize + delta),
    [fontSize, setFontSize],
  );

  const handleTerminalClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (hasActiveInteractive) return;
    const selection = window.getSelection()?.toString();
    if (selection) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, textarea, [role="listbox"]')) return;
    promptRef.current?.focus();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = windowRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(event.clientX - rect.left)}px`);
    el.style.setProperty('--my', `${Math.round(event.clientY - rect.top)}px`);
  };

  const reducedMotionMode = motionPref === 'full' ? 'never' : motionPref === 'reduced' ? 'always' : 'user';

  return (
    <MotionConfig reducedMotion={reducedMotionMode}>
      <AmbientBackground />

      <AnimatePresence>{booting && <BootSequence onDone={finishBoot} />}</AnimatePresence>

      <div
        className={`relative z-10 flex h-full w-full items-center justify-center transition-all duration-300 ${maximized ? 'p-0' : 'p-0 sm:p-3 lg:p-5'}`}
      >
        <motion.div
          ref={windowRef}
          onPointerMove={handlePointerMove}
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className={`ft-glass ft-spotlight flex h-full w-full flex-col overflow-hidden border transition-all duration-300 ${
            maximized ? 'max-w-none rounded-none border-0' : 'max-w-[1440px] sm:rounded-2xl'
          }`}
          style={{
            borderColor: 'var(--border-subtle)',
            boxShadow: maximized ? 'none' : 'var(--shadow-window)',
          }}
        >
          <TitleBar
            cwd={cwd}
            theme={theme}
            fontSize={fontSize}
            sidebarOpen={sidebarOpen}
            demoRunning={demoRunning}
            onExit={() => handleRun('exit')}
            onToggleSidebar={() => toggleSidebar()}
            onToggleMaximized={toggleMaximized}
            onToggleThemeMode={handleToggleThemeMode}
            onAdjustFontSize={handleAdjustFontSize}
            onExport={() => {
              exportTranscript();
            }}
            onToggleDemo={() => (demoRunning ? stopDemo() : startDemo())}
            onOpenShortcuts={openShortcutsModal}
            onOpenPalette={() => setPaletteOpen(true)}
          />

          <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
            {/* Terminal viewport */}
            <main
              ref={scrollRef}
              onClick={handleTerminalClick}
              aria-label="FOXTERM terminal output and command line"
              className="term-scroll flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4"
              style={{ fontSize: `${fontSize}px` }}
            >
              {sessionEnded ? (
                <div className="mx-auto max-w-3xl py-6">
                  <WelcomeCard
                    version={APP_VERSION}
                    sessionEnded
                    onRunCommand={handleRun}
                    onResume={() => {
                      resumeSession();
                      requestAnimationFrame(() => promptRef.current?.focus());
                    }}
                  />
                </div>
              ) : (
                <>
                  <OutputView
                    blocks={blocks}
                    onRunCommand={handleRun}
                    onResolveInteractive={resolveInteractive}
                    onCopySuccess={(cmd) =>
                      pushToast({ tone: 'info', title: 'Copied to clipboard', description: cmd })
                    }
                  />
                  {!hasActiveInteractive && (
                    <div className="mt-3">
                      <PromptInput
                        ref={promptRef}
                        shell={shell}
                        cwd={cwd}
                        history={history}
                        running={running}
                        disabled={hasActiveInteractive}
                        draftInput={draftInput}
                        onConsumeDraft={() => setDraftInput(null)}
                        onSubmit={handleRun}
                        onCancel={cancelRunning}
                        onClear={clearOutput}
                        onToggleSidebar={() => toggleSidebar()}
                        onAdjustFontSize={handleAdjustFontSize}
                      />
                    </div>
                  )}
                </>
              )}
            </main>

            {/* Collapsible sidebar */}
            <AnimatePresence initial={false}>
              {sidebarOpen && (
                <>
                  <motion.div
                    key="sidebar-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => toggleSidebar(false)}
                    className="fixed inset-0 z-20 bg-black/50 backdrop-blur-xs lg:hidden"
                    aria-hidden="true"
                  />
                  <motion.div
                    key="sidebar-drawer"
                    initial={{ x: 28, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: 28, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="fixed top-12 right-0 bottom-7 z-30 flex lg:static lg:z-auto"
                  >
                    <Sidebar
                      shell={shell}
                      cwd={cwd}
                      fsVersion={fsVersion}
                      statsVersion={statsVersion}
                      theme={theme}
                      fontSize={fontSize}
                      motionPref={motionPref}
                      tab={sidebarTab}
                      onTabChange={setSidebarTab}
                      onClose={() => toggleSidebar(false)}
                      onRunCommand={handleRun}
                      onSelectTheme={setTheme}
                      onFontSizeChange={setFontSize}
                      onMotionChange={setMotion}
                      onRequestReset={openResetModal}
                      onExport={() => {
                        exportTranscript();
                      }}
                      onStartDemo={startDemo}
                    />
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <StatusBar
            shell={shell}
            cwd={cwd}
            fsVersion={fsVersion}
            statsVersion={statsVersion}
            running={running}
            demoRunning={demoRunning}
            onStopDemo={stopDemo}
          />
        </motion.div>
      </div>

      <CommandPalette
        open={paletteOpen}
        shell={shell}
        onClose={() => setPaletteOpen(false)}
        onRunCommand={handleRun}
        onSelectTheme={setTheme}
        onStartDemo={startDemo}
        onRequestReset={openResetModal}
      />
      <ResetFsModal open={resetModalOpen} onCancel={closeResetModal} onConfirm={confirmFsReset} />
      <ShortcutsModal open={shortcutsModalOpen} onClose={closeShortcutsModal} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      {confettiId > 0 && <FoxConfetti burstId={confettiId} onDone={() => setConfettiId(0)} />}
    </MotionConfig>
  );
}

export default App;
