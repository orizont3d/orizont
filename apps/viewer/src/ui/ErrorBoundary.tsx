// When a part of the app throws while drawing (the course audit, F1): instead of a blank page, a calm card with the
// way back (reload; the view stays in the link). Around the whole app, and around the panels and dialogs so one of
// them failing leaves the map and the lists working. The card never shows the error itself, only a short reference
// code (core/error-code.ts); the error goes to the console and, in a build that reports, to the report, whose row
// gives the same code. A part of the code a new version replaced reloads the page once instead (core/chunk-error.ts).
import { Component, type ReactNode } from 'react';
import { CHUNK_BODY, isChunkError, reloadAfterUpdate } from '../core/chunk-error';
import { codeOf, seenOfThrown } from '../core/error-code';
import { reportError } from '../core/errors';
import type { Lang } from '../core/types';

import { catalogPair, text } from '../i18n';
interface Props { lang?: Lang; /** What this boundary guards, said in the message. */ part?: string; children: ReactNode }
/** `error` is kept to tell a part that did not load from a bug; it is never drawn. */
interface State { error: string | null; code: string }

const T = catalogPair('errorBoundary');

export function Crashed({ lang, part, error, code, onClose }: { lang: Lang; part?: string; error: string; code: string; onClose?: () => void }) {
  const t = T[lang];
  return (
    <div className="panel map-error" role="alert">
      <strong>{t.title}{part ? `: ${part}` : ''}</strong>
      <p>{isChunkError(error) ? CHUNK_BODY[lang] : t.body}</p>
      <p className="small mono">{text(lang, 'notices.code', { code })}</p>
      <div className="moment-row">
        <button type="button" className="primary-action" onClick={() => window.location.reload()}>{t.reload}</button>
        {onClose && <button type="button" className="chip" onClick={onClose}>{t.close}</button>}
      </div>
    </div>
  );
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, code: '' };
  static getDerivedStateFromError(e: unknown): State {
    return { error: e instanceof Error ? e.message || e.name : String(e), code: codeOf(seenOfThrown(e)) };
  }
  componentDidCatch(e: unknown) {
    const seen = seenOfThrown(e);
    if (isChunkError(seen.message) && reloadAfterUpdate()) return;
    // React has already written the error and its component stack to the console; this line ties it to the code.
    console.error(`Code ${codeOf(seen)}: ${seen.message}`);
    reportError(seen);
  }
  render() {
    if (this.state.error === null) return this.props.children;
    const lang = this.props.lang ?? (navigator.language.startsWith('ro') ? 'ro' : 'en');
    // A panel can be closed and tried again; the whole app only reloaded.
    return <Crashed lang={lang} part={this.props.part} error={this.state.error} code={this.state.code} onClose={this.props.part ? () => this.setState({ error: null, code: '' }) : undefined} />;
  }
}
