import { useEffect, useState } from 'react';

/** How many items of a long list to draw now: `first` at once, then `step` more every `ms` until all of them. A list built in
 * slices never freezes the screen; `resetKey` (a filter, say) starts the count again. */
export function useProgressive(count: number, first = 8, step = 6, resetKey: unknown = 0, ms = 50): number {
  const [s, setS] = useState({ key: resetKey, n: first });
  const n = s.key === resetKey ? s.n : first;
  useEffect(() => {
    if (n >= count) return;
    const h = setTimeout(() => setS({ key: resetKey, n: Math.min(count, n + step) }), ms);
    return () => clearTimeout(h);
  }, [n, count, step, ms, resetKey]);
  return Math.min(n, count);
}
