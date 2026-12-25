// The place and step being exported, above the export canvas (core/export-now.ts). Announced politely while the
// dialog is idle; aria-live off during the export, so a screen reader is not read every subtitle at frame pace.
import { exportNowHead, type ExportNow } from '../core/export-now';

export function ExportNowLine({ now, running }: { now: ExportNow; running: boolean }) {
  return (
    <div className="export-now" data-export-now="" aria-live={running ? 'off' : 'polite'} aria-atomic="true">
      <p className="export-now-place">{exportNowHead(now)}</p>
      {now.line && <p className="export-now-line">{now.line}</p>}
    </div>
  );
}
