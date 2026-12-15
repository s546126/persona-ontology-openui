// LocalStorage persistence for the Ontology Kernel Base

import { createDefaultBase } from "./templates";
import type { Base } from "./types";

const STORAGE_KEY = "openontology:kernel:v1";

export function loadBase(): Base {
  if (typeof window === "undefined" || !window.localStorage) {
    return createDefaultBase();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultBase();
      saveBase(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Base;
    if (parsed && parsed.format === 1 && Array.isArray(parsed.spaces) && parsed.spaces.length > 0) {
      return parsed;
    }
  } catch {
    // Corrupted localStorage falls back cleanly to fresh defaults
  }
  const fresh = createDefaultBase();
  saveBase(fresh);
  return fresh;
}

export function saveBase(base: Base): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(base));
  } catch {
    // Ignore quota errors in private browsing
  }
}

export function resetBase(): Base {
  const fresh = createDefaultBase();
  saveBase(fresh);
  return fresh;
}
