import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { api } from '../api';
import { playFocusCompleteAlarm } from '../utils/alarm';
import { todayISO } from '../utils/dates';

interface FocusTimerProps {
  onSessionLogged: () => void;
}

const PRESETS = [25, 90];

export function FocusTimer({ onSessionLogged }: FocusTimerProps) {
  const [preset, setPreset] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);
  const [justLogged, setJustLogged] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playFocusCompleteAlarm();
          api
            .logFocusSession(todayISO(), preset)
            .then(() => {
              setJustLogged(true);
              onSessionLogged();
              window.setTimeout(() => setJustLogged(false), 3000);
            })
            .catch(() => {});
          return preset * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, preset, onSessionLogged]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const selectPreset = (m: number) => {
    setRunning(false);
    setPreset(m);
    setSecondsLeft(m * 60);
  };

  return (
    <div className="flex items-center gap-2 border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1">
      <Timer className="w-3.5 h-3.5 text-[var(--fg-muted)]" />
      <span className="font-mono-num text-xs font-semibold tracking-wider w-11 text-center">
        {mins}:{secs}
      </span>

      <button
        type="button"
        onClick={() => setRunning((r) => !r)}
        aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
        className="p-1 hover:bg-[var(--surface-hover)] text-[var(--fg)] transition-colors cursor-pointer"
        title={running ? 'Pause' : 'Start focus'}
      >
        {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
      </button>

      <button
        type="button"
        onClick={() => {
          setRunning(false);
          setSecondsLeft(preset * 60);
        }}
        aria-label="Reset focus timer"
        className="p-1 hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
        title="Reset"
      >
        <RotateCcw className="w-3 h-3" />
      </button>

      <div className="hidden sm:flex items-center border-l border-[var(--border)] pl-2 gap-1">
        {PRESETS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => selectPreset(m)}
            className={`font-mono-num text-[10px] px-1.5 py-0.5 cursor-pointer transition-colors ${
              preset === m
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
            }`}
          >
            {m}m
          </button>
        ))}
      </div>

      {justLogged && (
        <span className="font-mono-num text-[10px] uppercase tracking-wider text-[var(--fg)] pl-1">
          +{preset}m logged
        </span>
      )}
    </div>
  );
}
