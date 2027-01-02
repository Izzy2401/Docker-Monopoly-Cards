import type { ThemeMode } from './settings';

/**
 * The theme is a `data-theme` attribute on <html>, never a class on a
 * component, so the whole document (including the modals that render outside
 * the game screen) picks it up from one place.
 */
export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Pure half of the decision: an explicit choice beats the OS, "System" defers to it. */
export function resolveDark(mode: ThemeMode, prefersDark: boolean): boolean {
  return mode === 'dark' || (mode === 'system' && prefersDark);
}

/** Resolves the setting to a real scheme and writes it on <html>. */
export function applyTheme(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = resolveDark(mode, systemPrefersDark()) ? 'dark' : 'light';
}

/**
 * Re-applies the theme when the OS switches scheme while the page is open, but
 * only while the setting is "System" — an explicit Light/Dark choice wins.
 * Returns an unsubscribe function.
 */
export function watchSystemTheme(mode: ThemeMode, onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => { if (mode === 'system') onChange(); };
  // Safari < 14 only has the deprecated addListener form.
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }
  query.addListener(handler);
  return () => query.removeListener(handler);
}
