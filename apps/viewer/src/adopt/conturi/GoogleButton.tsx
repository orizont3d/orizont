// The "Sign in with Google" button, drawn as Google's branding guidelines for it ask
// (developers.google.com/identity/branding-guidelines): the light theme (white #FFFFFF fill, a 1 px #747775 stroke,
// #1F1F1F text), the standard four-color "G" at 20 px on the left, 12 px padding, 10 px between the mark and the text,
// Google's own words ("Sign in with Google", "Sign up with Google" and their translations), never re-colored. Two
// changes for the app's accessibility rules: 44 px high (the app's target size, Google asks at least 40), and the
// app's 3 px focus ring. The text is the accessible name; the mark is decoration (aria-hidden). Contrast: text 16.8:1,
// stroke 4.6:1 on white. No Google script and no Google font are loaded: the button is plain HTML until it is pressed.
import type { CSSProperties } from 'react';

const BUTTON: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, width: '100%', minHeight: 44, padding: '0 12px',
  background: '#FFFFFF', color: '#1F1F1F', border: '1px solid #747775', borderRadius: 4, cursor: 'pointer',
  font: "500 14px/20px Roboto, Arial, system-ui, sans-serif", letterSpacing: '0.25px',
};

/** Google's "G" mark (the standard colors), as Google ships it for the sign-in button. A trademark of Google LLC,
 *  used as its branding guidelines allow (THIRD_PARTY.md). */
export function GoogleMark() {
  return (
    <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 48 48" style={{ flex: 'none', display: 'block' }}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export interface GoogleButtonProps { label: string; onClick: () => void; disabled?: boolean }

export default function GoogleButton({ label, onClick, disabled = false }: GoogleButtonProps) {
  return (
    <button type="button" className="od-acc-google" style={BUTTON} onClick={onClick} disabled={disabled}>
      <GoogleMark />
      <span>{label}</span>
    </button>
  );
}
