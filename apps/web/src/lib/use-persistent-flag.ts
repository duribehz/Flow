import { useState } from "react";

/** A boolean remembered in this browser (e.g. whether a side panel was left open). */
export function usePersistentFlag(key: string, initial = false) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : stored === "1";
    } catch {
      return initial;
    }
  });

  function update(next: boolean) {
    setValue(next);
    try {
      localStorage.setItem(key, next ? "1" : "0");
    } catch {
      // Storage unavailable (private mode, blocked site data): keep the in-memory value.
    }
  }

  return [value, update] as const;
}
