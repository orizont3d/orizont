// `?f=<name>[,<name>]`: the adopted features switched on for this visit. Off by default; unknown names are ignored;
// the order is the registry's, each name once. Repeated parameters (`?f=a&f=b`) add up. An alias (`fisa` for the
// `site-card` folder) reads as the feature's own name.
export function parseFlags(search: string, known: readonly string[], aliases: Readonly<Record<string, string>> = {}): string[] {
  const asked = new Set(
    new URLSearchParams(search).getAll('f')
      .flatMap((v) => v.split(','))
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .map((s) => aliases[s] ?? s),
  );
  return known.filter((k) => asked.has(k));
}
