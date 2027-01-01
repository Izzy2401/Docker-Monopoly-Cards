import { X } from 'lucide-react';
import {
  BOT_SPEED_LABEL, BOT_SPEEDS, DIFFICULTIES, DIFFICULTY_HINT, DIFFICULTY_LABEL,
  type BotSpeed, type Difficulty, type Settings,
} from '../settings';

export function SettingsDialog({ settings, onChange, onClose }: {
  settings: Settings;
  onChange: (next: Settings) => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <section className="interaction-dialog settings-dialog" role="dialog" aria-modal="true" aria-label="Settings">
        <button className="dialog-close" onClick={onClose} aria-label="Close settings"><X size={20} /></button>
        <span className="eyebrow">TABLE PREFERENCES</span>
        <h2>Settings</h2>
        <div className="setting-block">
          <label className="field-label">COMPUTER DIFFICULTY</label>
          <div className="segmented-control settings-segments">
            {DIFFICULTIES.map((level) => (
              <button key={level} className={settings.difficulty === level ? 'segment-active' : ''} aria-pressed={settings.difficulty === level} onClick={() => onChange({ ...settings, difficulty: level as Difficulty })}>{DIFFICULTY_LABEL[level]}</button>
            ))}
          </div>
          <p className="setting-hint">{DIFFICULTY_HINT[settings.difficulty]}</p>
        </div>
        <div className="setting-block">
          <label className="field-label">OPPONENT HANDS</label>
          <div className="segmented-control settings-segments">
            <button className={settings.revealOpponentHands ? 'segment-active' : ''} aria-pressed={settings.revealOpponentHands} onClick={() => onChange({ ...settings, revealOpponentHands: true })}>Show names</button>
            <button className={!settings.revealOpponentHands ? 'segment-active' : ''} aria-pressed={!settings.revealOpponentHands} onClick={() => onChange({ ...settings, revealOpponentHands: false })}>Hide</button>
          </div>
          <p className="setting-hint">Show each computer card's name and icon instead of a plain back. Online tables keep hands hidden either way.</p>
        </div>
        <div className="setting-block">
          <label className="field-label">RENT SOUNDS</label>
          <div className="segmented-control settings-segments">
            <button className={settings.memeSounds ? 'segment-active' : ''} aria-pressed={settings.memeSounds} onClick={() => onChange({ ...settings, memeSounds: true })}>Meme ladder</button>
            <button className={!settings.memeSounds ? 'segment-active' : ''} aria-pressed={!settings.memeSounds} onClick={() => onChange({ ...settings, memeSounds: false })}>Plain</button>
          </div>
          <p className="setting-hint">Small rent gets a "bruh", bigger rent gets a ka-ching, air horn or fanfare.</p>
        </div>
        <div className="setting-block">
          <label className="field-label">COMPUTER SPEED</label>
          <div className="segmented-control settings-segments">
            {BOT_SPEEDS.map((speed) => (
              <button key={speed} className={settings.botSpeed === speed ? 'segment-active' : ''} aria-pressed={settings.botSpeed === speed} onClick={() => onChange({ ...settings, botSpeed: speed as BotSpeed })}>{BOT_SPEED_LABEL[speed]}</button>
            ))}
          </div>
          <p className="setting-hint">How long the computer pauses between moves.</p>
        </div>
      </section>
    </div>
  );
}
