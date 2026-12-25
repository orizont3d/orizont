// The big year of a reveal (M3), live in the map stage: the counter the buildings follow, with the module's label.
import './RevealCounter.styles.css';
interface Props { year: number; label: string; size: number }
export function RevealCounter({ year, label, size }: Props) {
  if (size <= 0) return null;
  return (
    <div className="reveal-counter" role="status" aria-live="off" style={{ fontSize: `${size}vh` }}>
      <strong className="mono">{Math.floor(year)}</strong>
      <span className="small">{label}</span>
    </div>
  );
}
