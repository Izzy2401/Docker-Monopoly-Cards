export type SoundName = 'click' | 'card' | 'coin' | 'turn' | 'error' | 'deal' | 'win' | 'chat';

export type RentBand = 'bruh' | 'ka-ching' | 'air-horn' | 'fanfare';

/**
 * How loud the joke is. Small rent is anticlimactic, a big one gets a fanfare.
 * Kept pure so the mapping can be tested without an audio context.
 */
export function rentBand(amount: number): RentBand {
  if (amount <= 2) return 'bruh';
  if (amount <= 4) return 'ka-ching';
  if (amount <= 6) return 'air-horn';
  return 'fanfare';
}

class SoundManager {
  private context: AudioContext | null = null;
  enabled = typeof localStorage === 'undefined' || localStorage.getItem('deal-house-sound') !== 'off';

  unlock() {
    if (!this.enabled) return;
    if (!this.context) {
      const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) this.context = new AudioContextClass();
    }
    if (this.context?.state === 'suspended') void this.context.resume();
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (typeof localStorage !== 'undefined') localStorage.setItem('deal-house-sound', enabled ? 'on' : 'off');
    if (enabled) {
      this.unlock();
      this.play('click');
    }
  }

  private tone(frequency: number, duration: number, volume: number, delay = 0, type: OscillatorType = 'sine') {
    if (!this.context) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  play(name: SoundName) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.context) return;
    switch (name) {
      case 'click': this.tone(460, 0.045, 0.014, 0, 'triangle'); break;
      case 'card':
        this.tone(240, 0.055, 0.025, 0, 'triangle');
        this.tone(410, 0.04, 0.012, 0.035, 'sine');
        break;
      case 'coin':
        this.tone(880, 0.12, 0.025);
        this.tone(1320, 0.2, 0.022, 0.07);
        break;
      case 'turn':
        this.tone(523, 0.12, 0.02);
        this.tone(659, 0.18, 0.02, 0.1);
        break;
      case 'error':
        this.tone(190, 0.13, 0.025, 0, 'sawtooth');
        this.tone(145, 0.16, 0.02, 0.1, 'sawtooth');
        break;
      case 'deal':
        [300, 370, 440].forEach((frequency, index) => this.tone(frequency, 0.09, 0.018, index * 0.065, 'triangle'));
        break;
      case 'chat':
        this.tone(660, 0.07, 0.012);
        this.tone(880, 0.1, 0.01, 0.06);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((frequency, index) => this.tone(frequency, 0.38, 0.025, index * 0.13, 'triangle'));
        this.tone(1319, 0.6, 0.018, 0.55);
        break;
    }
  }

  /** The meme ladder: the bigger the rent, the bigger the noise. */
  rent(amount: number, meme = true) {
    if (!this.enabled) return;
    if (!meme) { this.play('coin'); return; }
    this.unlock();
    if (!this.context) return;
    switch (rentBand(amount)) {
      case 'bruh':
        // A low, falling grunt: "that's it?"
        this.tone(150, 0.16, 0.03, 0, 'sawtooth');
        this.tone(104, 0.26, 0.026, 0.13, 'sawtooth');
        break;
      case 'ka-ching':
        // Two-note register stab.
        this.tone(988, 0.1, 0.03, 0, 'square');
        this.tone(1319, 0.18, 0.026, 0.08, 'square');
        break;
      case 'air-horn':
        // Three rising blasts.
        [330, 392, 466].forEach((frequency, index) => this.tone(frequency, 0.14, 0.03, index * 0.14, 'sawtooth'));
        break;
      case 'fanfare':
        [523, 659, 784, 1047].forEach((frequency, index) => this.tone(frequency, 0.22, 0.026, index * 0.1, 'square'));
        this.tone(1568, 0.5, 0.016, 0.46, 'triangle');
        break;
    }
  }
}

export const sounds = new SoundManager();
