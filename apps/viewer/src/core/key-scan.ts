// A scan for keys and secrets before a repository goes public: the shapes of the common providers' keys, and
// a generic "name = long random value" for names that say key / secret / token. Pure: text in, findings out. Heuristic
// (patterns, not proof): a hit is a reason to look, and silence is not a guarantee. The CLI is scripts/scan-keys.mts.
export interface KeyFinding { rule: string; line: number; /** The match with its middle hidden, never the whole secret. */ sample: string }

const RULES: { rule: string; re: RegExp }[] = [
  { rule: 'google-api-key', re: /AIza[0-9A-Za-z_-]{35}/g },
  { rule: 'aws-access-key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { rule: 'mapbox-token', re: /\b[ps]k\.eyJ[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{10,}/g },
  { rule: 'github-token', re: /\bgh[pousr]_[0-9A-Za-z]{36,}\b/g },
  { rule: 'slack-token', re: /\bxox[abprs]-[0-9A-Za-z-]{10,}/g },
  { rule: 'private-key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g },
  { rule: 'stripe-key', re: /\b[sr]k_live_[0-9A-Za-z]{20,}/g },
  // name = "value" for a name that says key / secret / token / password, a value of 20+ key-like characters.
  { rule: 'named-secret', re: /\b[\w.-]*(?:api[_-]?key|secret|token|passwd|password)[\w.-]*["']?\s*[:=]\s*["'][0-9A-Za-z_\-+/=]{20,}["']/gi },
];

const hide = (s: string) => (s.length <= 12 ? '***' : `${s.slice(0, 4)}...${s.slice(-2)}`);

/** Findings in one file's text. A line marked `scan-keys: allow` is skipped (a documented example). */
export function findKeys(text: string): KeyFinding[] {
  const out: KeyFinding[] = [];
  text.split('\n').forEach((line, i) => {
    if (line.includes('scan-keys: allow')) return;
    for (const { rule, re } of RULES) {
      re.lastIndex = 0;
      for (let m = re.exec(line); m; m = re.exec(line)) out.push({ rule, line: i + 1, sample: hide(m[0]) });
    }
  });
  return out;
}

/** Files a scan skips: binaries, lock files, the data the pipeline builds. */
export const SKIP = /\.(?:png|jpe?g|webp|gif|ico|woff2?|ttf|pmtiles|mp4|webm|pdf|glb|ktx2|zip)$|(?:^|\/)package-lock\.json$|(?:^|\/)node_modules\//i;
