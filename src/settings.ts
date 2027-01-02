export type Difficulty = 'casual' | 'normal' | 'hard';
export type BotSpeed = 'fast' | 'normal' | 'slow';
/** Colour scheme: follow the OS/browser, or force one. */
export type ThemeMode = 'system' | 'light' | 'dark';

export interface Settings {
  difficulty: Difficulty;
  botSpeed: BotSpeed;
  /** Play the meme ladder for rent instead of a plain coin sound. */
  memeSounds: boolean;
  theme: ThemeMode;
}

const STORAGE_KEY = 'deal-house-settings';

export const DEFAULT_SETTINGS: Settings = { difficulty: 'normal', botSpeed: 'normal', memeSounds: true, theme: 'system' };

export const DIFFICULTIES: Difficulty[] = ['casual', 'normal', 'hard'];
export const BOT_SPEEDS: BotSpeed[] = ['fast', 'normal', 'slow'];
export const THEMES: ThemeMode[] = ['system', 'light', 'dark'];

export const THEME_LABEL: Record<ThemeMode, string> = { system: 'System', light: 'Light', dark: 'Dark' };

export const THEME_HINT: Record<ThemeMode, string> = {
  system: 'Follows your operating system or browser setting, and updates live when it changes.',
  light: 'Always the light table.',
  dark: 'Always the dark table.',
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  casual: 'Casual',
  normal: 'Normal',
  hard: 'Hard',
};

export const DIFFICULTY_HINT: Record<Difficulty, string> = {
  casual: 'Bots play loosely and often miss a good steal.',
  normal: 'Bots play a balanced game.',
  hard: 'Bots steal aggressively and rarely miss a Just Say No.',
};

export const BOT_SPEED_MS: Record<BotSpeed, number> = {
  fast: 500,
  normal: 1500,
  slow: 2800,
};

export const BOT_SPEED_LABEL: Record<BotSpeed, string> = {
  fast: 'Fast',
  normal: 'Normal',
  slow: 'Slow',
};

/**
 * How willing a bot is to spend a Just Say No. `counter` is the chance to
 * counter an opponent's No, `full` covers a Deal Breaker, and the payment
 * bands are keyed by the size of the demand.
 */
export const SAY_NO_CHANCE: Record<Difficulty, {
  counter: number; full: number; other: number;
  paymentHigh: number; paymentMid: number; paymentLow: number;
}> = {
  casual: { counter: 0.3, full: 0.5, other: 0.25, paymentHigh: 0.5, paymentMid: 0.25, paymentLow: 0.1 },
  normal: { counter: 0.65, full: 0.85, other: 0.45, paymentHigh: 0.9, paymentMid: 0.55, paymentLow: 0.25 },
  hard: { counter: 0.92, full: 0.98, other: 0.7, paymentHigh: 0.98, paymentMid: 0.85, paymentLow: 0.55 },
};

/** Chance a bot declines a steal it could make, and banks instead. */
export const STEAL_SKIP_CHANCE: Record<Difficulty, number> = {
  casual: 0.45,
  normal: 0.12,
  hard: 0,
};

/** Chance a casual bot aims at the weakest opponent instead of the leader. */
export const WEAK_TARGET_CHANCE: Record<Difficulty, number> = {
  casual: 0.45,
  normal: 0,
  hard: 0,
};

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<Settings> | null;
    if (!raw) return { ...DEFAULT_SETTINGS };
    return {
      difficulty: DIFFICULTIES.includes(raw.difficulty as Difficulty) ? (raw.difficulty as Difficulty) : DEFAULT_SETTINGS.difficulty,
      botSpeed: BOT_SPEEDS.includes(raw.botSpeed as BotSpeed) ? (raw.botSpeed as BotSpeed) : DEFAULT_SETTINGS.botSpeed,
      memeSounds: typeof raw.memeSounds === 'boolean' ? raw.memeSounds : DEFAULT_SETTINGS.memeSounds,
      theme: THEMES.includes(raw.theme as ThemeMode) ? (raw.theme as ThemeMode) : DEFAULT_SETTINGS.theme,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}
