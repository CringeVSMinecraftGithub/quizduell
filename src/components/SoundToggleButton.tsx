import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isSoundMuted, playSound, toggleSoundMuted } from '../lib/sound';

interface SoundToggleButtonProps {
  className?: string;
}

export function SoundToggleButton({ className = '' }: SoundToggleButtonProps) {
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  function handleToggle() {
    const next = toggleSoundMuted();
    setMuted(next);
    if (!next) {
      playSound('pick');
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={muted ? 'Ton einschalten' : 'Ton stummschalten'}
      aria-pressed={muted}
      title={muted ? 'Ton einschalten' : 'Ton stummschalten'}
      className={`inline-flex items-center justify-center p-2 rounded-lg bg-[#0d1a33] border border-slate-700/80 hover:border-sky-400/70 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0 min-h-[40px] min-w-[40px] ${className}`}
    >
      {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-sky-300" />}
    </button>
  );
}
