// The dialogs' close button: an icon with its name read out and shown on hover; the ref is where useDialog puts the
// focus when the dialog opens.
import type { Ref } from 'react';
import { X } from 'lucide-react';

interface Props { ref: Ref<HTMLButtonElement>; label: string; onClose: () => void; className?: string }

export function CloseButton({ ref, label, onClose, className = 'icon-button space-close' }: Props) {
  return <button ref={ref} type="button" className={className} onClick={onClose} aria-label={label} title={label}><X size={16} strokeWidth={1.5} aria-hidden="true" /></button>;
}
