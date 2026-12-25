// Stories the visitor has opened (explored) or played stay marked on this browser: the list shows both.
import { useCallback, useState } from 'react';

function read(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]') as string[]); } catch { return new Set(); }
}

/** A remembered set of story ids: 'od-unlocked' (opened) or 'od-played' (the tour was played). */
export function useRemembered(KEY: 'od-unlocked' | 'od-played'): [Set<string>, (id: string) => void] {
  const [set, setSet] = useState<Set<string>>(() => read(KEY));
  const add = useCallback((id: string) => {
    setSet((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev).add(id);
      try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch { /* private mode: the mark lasts for the session */ }
      return next;
    });
  }, [KEY]);
  return [set, add];
}

export const useUnlocked = () => useRemembered('od-unlocked');
export const usePlayed = () => useRemembered('od-played');
