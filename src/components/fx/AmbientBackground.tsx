/** Animated aurora + grid + grain backdrop rendered behind the terminal window. */
export function AmbientBackground() {
  return (
    <div className="ft-aurora" aria-hidden="true">
      <div className="ft-blob ft-blob-1" />
      <div className="ft-blob ft-blob-2" />
      <div className="ft-blob ft-blob-3" />
      <div className="ft-grid" />
      <div className="ft-noise" />
    </div>
  );
}
