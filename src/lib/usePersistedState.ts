import { useCallback, useState } from "react";

/**
 * String state mirrored into localStorage so a chosen filter survives reloads.
 * A stored value only wins when it is one the current menu actually offers.
 */
export function usePersistedState<T extends string>(
  key: string,
  initial: T,
  allowed: readonly T[],
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null && allowed.some((option) => option === stored)) {
        return stored as T;
      }
    } catch {
      // Storage can be unavailable; the default still applies.
    }
    return initial;
  });

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // The selection still applies for this session.
      }
    },
    [key],
  );

  return [value, update];
}
