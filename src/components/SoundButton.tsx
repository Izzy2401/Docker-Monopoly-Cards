import { Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { sounds } from '../audio';

export function SoundButton({ dark = false }: { dark?: boolean }) {
  const [enabled, setEnabled] = useState(sounds.enabled);
  return <button className={`sound-button ${dark ? 'sound-button-dark' : ''}`} onClick={() => { const next = !enabled; setEnabled(next); sounds.setEnabled(next); }} aria-label={enabled ? 'Mute game sounds' : 'Enable game sounds'} title={enabled ? 'Mute game sounds' : 'Enable game sounds'}>{enabled ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>;
}
