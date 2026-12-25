// No panel is ever completely empty. An empty list says what is missing, why, and gives one action when there is one
// to take (a button of at least 44 px on a phone). Used by the layer, story, data and chart panels.
import './empty-state.css';
import type { ReactNode } from 'react';

export interface EmptyAction { label: string; onClick: () => void }

export function EmptyState({ title, hint, action, as: Tag = 'div' }: { title: string; hint?: ReactNode; action?: EmptyAction; as?: 'div' | 'li' | 'p' }) {
  return (
    <Tag className="empty-state empty-state-box" role="status">
      <strong className="empty-title">{title}</strong>
      {hint && <span className="empty-hint">{hint}</span>}
      {action && <button type="button" className="chip empty-action" onClick={action.onClick}>{action.label}</button>}
    </Tag>
  );
}
