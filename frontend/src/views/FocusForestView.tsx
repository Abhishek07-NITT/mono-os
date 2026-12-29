import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Lock,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api';
import { IsometricLand } from '../components/IsometricLand';
import { ModalDialog } from '../components/ModalDialog';
import { PlantIllustration } from '../components/PlantIllustration';
import {
  getAutoSpeciesForDuration,
  getForestBiome,
  getSpeciesById,
  PLOTS_PER_FOREST,
} from '../data/forests';
import type { FocusSession } from '../types';
import { playBreakCompleteAlarm, playFocusCompleteAlarm } from '../utils/alarm';
import { todayISO } from '../utils/dates';

interface FocusForestViewProps {
  sessions: FocusSession[];
  onRefresh: () => Promise<void>;
}

const MAX_FOCUS_MINUTES = 90;
const BREAK_MINUTES = 5;

type Phase = 'focus' | 'break';

function formatDurationLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function FocusForestView({ sessions, onRefresh }: FocusForestViewProps) {
  const [focusMinutes, setFocusMinutes] = useState<number>(25);
  const [phase, setPhase] = useState<Phase>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);
  const [label, setLabel] = useState('');
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [justPlanted, setJustPlanted] = useState<string | null>(null);
  const [codexOpen, setCodexOpen] = useState(false);
  const sessionLoggedRef = useRef(false);
  const targetEndTimeRef = useRef<number | null>(null);

  // Chronological oldest -> newest so trees fill Forest 1 (slots 0..15), then Forest 2 (16..31), etc.
  const chronologicalSessions = useMemo(
    () => [...sessions].reverse(),
    [sessions]
  );

  // Highest unlocked forest: when a forest hits 16/16, the next forest opens immediately!
  const highestForestUnlocked = Math.floor(chronologicalSessions.length / PLOTS_PER_FOREST) + 1;
  const [viewingForestNum, setViewingForestNum] = useState<number>(highestForestUnlocked);

  useEffect(() => {
    setViewingForestNum(highestForestUnlocked);
  }, [highestForestUnlocked]);

  const activeBiome = useMemo(
    () => getForestBiome(highestForestUnlocked),
    [highestForestUnlocked]
  );
  const viewingBiome = useMemo(
    () => getForestBiome(viewingForestNum),
    [viewingForestNum]
  );

  const viewingTrees = useMemo(() => {
    const start = (viewingForestNum - 1) * PLOTS_PER_FOREST;
    return chronologicalSessions.slice(start, start + PLOTS_PER_FOREST);
  }, [chronologicalSessions, viewingForestNum]);

  const activePlant = useMemo(
    () => getAutoSpeciesForDuration(focusMinutes, activeBiome),
    [focusMinutes, activeBiome]
  );

  const totalPhaseSeconds =
    phase === 'focus' ? focusMinutes * 60 : BREAK_MINUTES * 60;
  const elapsedSeconds = Math.max(0, totalPhaseSeconds - secondsLeft);
  // Quantize SVG growth to 20 steps so IsometricLand + PlantIllustration stay idle between steps
  const rawGrowth =
    phase === 'focus'
      ? running || elapsedSeconds > 0
        ? elapsedSeconds / totalPhaseSeconds
        : 1
      : 1;
  const growthProgress = Math.floor(rawGrowth * 20) / 20;

  // Drift-free, low-CPU countdown: pauses visual re-renders while tab is hidden and syncs immediately on return
  useEffect(() => {
    if (!running) {
      targetEndTimeRef.current = null;
      return;
    }
    sessionLoggedRef.current = false;
    targetEndTimeRef.current = Date.now() + secondsLeft * 1000;

    const syncRemaining = () => {
      if (targetEndTimeRef.current === null) return;
      const remaining = Math.max(
        0,
        Math.ceil((targetEndTimeRef.current - Date.now()) / 1000)
      );
      if (remaining === 0 || !document.hidden) {
        setSecondsLeft((prev) => (prev === remaining ? prev : remaining));
      }
    };

    const id = window.setInterval(syncRemaining, 1000);
    const onVisibility = () => {
      if (!document.hidden) syncRemaining();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running]);

  // Handle phase completion exactly once when secondsLeft hits 0
  useEffect(() => {
    if (!running || secondsLeft > 0 || sessionLoggedRef.current) return;
    sessionLoggedRef.current = true;
    setRunning(false);

    if (phase === 'focus') {
      if (alarmEnabled) playFocusCompleteAlarm();
      const chosen = getAutoSpeciesForDuration(focusMinutes, activeBiome);
      api
        .logFocusSession(todayISO(), focusMinutes, chosen.id, label.trim())
        .then(() => {
          setJustPlanted(
            `${chosen.name} (${formatDurationLabel(focusMinutes)}) planted in ${activeBiome.name}!`
          );
          onRefresh();
          window.setTimeout(() => setJustPlanted(null), 6000);
        })
        .catch(() => {});
      setPhase('break');
      setSecondsLeft(BREAK_MINUTES * 60);
    } else {
      if (alarmEnabled) playBreakCompleteAlarm();
      setPhase('focus');
      setSecondsLeft(focusMinutes * 60);
    }
  }, [
    running,
    secondsLeft,
    phase,
    focusMinutes,
    label,
    alarmEnabled,
    activeBiome,
    onRefresh,
  ]);

  const applyFocusDuration = (mins: number) => {
    const clamped = Math.max(1, Math.min(MAX_FOCUS_MINUTES, Math.round(mins)));
    setRunning(false);
    setPhase('focus');
    setFocusMinutes(clamped);
    setSecondsLeft(clamped * 60);
  };

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft(phase === 'focus' ? focusMinutes * 60 : BREAK_MINUTES * 60);
  };

  const handleSkipBreak = () => {
    setRunning(false);
    setPhase('focus');
    setSecondsLeft(focusMinutes * 60);
  };

  const minsStr = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsStr = String(secondsLeft % 60).padStart(2, '0');
  const totalMinutesAll = sessions.reduce((acc, s) => acc + s.duration_minutes, 0);
  const nextForestUnlockSpecies = getSpeciesById(
    getForestBiome(highestForestUnlocked + 1).unlockedSpeciesId
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Focus Forest</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-1">
            Fill each 16-tree land plot to unlock the next forest &amp; new tree species (25 designed forests, then randomized endless biomes).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAlarmEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 border border-[var(--border)] px-2.5 py-1.5 text-xs hover:border-[var(--border-strong)] cursor-pointer"
            title={alarmEnabled ? 'Mute completion alarm' : 'Enable completion alarm'}
          >
            {alarmEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[var(--fg-muted)]" />
            )}
            <span>{alarmEnabled ? 'Alarm On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => playFocusCompleteAlarm()}
            className="inline-flex items-center gap-1.5 border border-[var(--border)] px-2.5 py-1.5 text-xs hover:border-[var(--border-strong)] cursor-pointer"
            title="Test completion alarm chime"
          >
            <Bell className="w-3.5 h-3.5" /> Test
          </button>

          <button
            type="button"
            onClick={() => setCodexOpen(true)}
            className="inline-flex items-center gap-1.5 bg-[var(--accent)] text-[var(--accent-fg)] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Trees className="w-3.5 h-3.5" /> 25 Forests
          </button>
        </div>
      </div>

      {/* Main 12-Col Layout: Isometric Forest Land (Left 7) | Timer Studio (Right 5) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Isometric Forest Land + Forest Switcher */}
        <div className="xl:col-span-7 space-y-4">
          <IsometricLand
            biome={viewingBiome}
            trees={viewingTrees}
            growingSpeciesId={activePlant.id}
            growingMinutes={focusMinutes}
            growingProgress={growthProgress}
            isGrowing={
              viewingForestNum === highestForestUnlocked &&
              phase === 'focus' &&
              (running || elapsedSeconds > 0)
            }
          />

          {/* Forest Navigation & Unlock Progress */}
          <div className="border border-[var(--border)] bg-[var(--bg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={viewingForestNum <= 1}
                onClick={() => setViewingForestNum((n) => Math.max(1, n - 1))}
                aria-label="Previous forest"
                className="border border-[var(--border)] p-1.5 hover:border-[var(--border-strong)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-xs font-semibold">
                Forest {viewingForestNum} of {highestForestUnlocked}
              </span>
              <button
                type="button"
                disabled={viewingForestNum >= highestForestUnlocked}
                onClick={() =>
                  setViewingForestNum((n) => Math.min(highestForestUnlocked, n + 1))
                }
                aria-label="Next forest"
                className="border border-[var(--border)] p-1.5 hover:border-[var(--border-strong)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-xs text-[var(--fg-muted)] font-mono-num">
              {PLOTS_PER_FOREST -
                (chronologicalSessions.length % PLOTS_PER_FOREST)}{' '}
              more trees to unlock{' '}
              <span className="text-[var(--fg)] font-semibold">
                Forest #{highestForestUnlocked + 1} ({nextForestUnlockSpecies.name})
              </span>
            </div>
          </div>

          {/* Summary Stats Strip */}
          <div className="grid grid-cols-2 gap-3">
            <div className="border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <div className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                Total Trees
              </div>
              <div className="font-mono-num text-xl font-bold mt-0.5">
                {sessions.length}
              </div>
            </div>
            <div className="border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <div className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                Total Focus
              </div>
              <div className="font-mono-num text-xl font-bold mt-0.5">
                {formatDurationLabel(totalMinutesAll)}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Timer Controls & Species Selector */}
        <section className="xl:col-span-5 border border-[var(--border-strong)] bg-[var(--bg)] p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-col items-center text-center space-y-4">
            {/* Phase Badge */}
            <div className="flex items-center gap-2">
              <span
                className={`font-mono-num text-[10px] uppercase tracking-widest px-2.5 py-1 border ${
                  phase === 'focus'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                    : 'border-[var(--border-strong)] text-[var(--fg)]'
                }`}
              >
                {phase === 'focus' ? 'Focus Block' : '5m Break'}
              </span>
              {phase === 'focus' && (
                <span className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                  Growing: {activePlant.name}
                </span>
              )}
            </div>

            {/* Live Growing Preview */}
            <div className="w-32 h-32 border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center">
              {phase === 'break' ? (
                <Coffee className="w-11 h-11" />
              ) : (
                <PlantIllustration
                  type={activePlant.id}
                  size={108}
                  durationMinutes={focusMinutes}
                  growth={growthProgress}
                />
              )}
            </div>

            {/* Clock + Progress */}
            <div className="space-y-2 w-full">
              <div className="font-mono-num text-5xl font-bold tracking-tight">
                {minsStr}:{secsStr}
              </div>
              <div className="h-1.5 w-full bg-[var(--surface-hover)] border border-[var(--border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{
                    width: `${Math.round((elapsedSeconds / totalPhaseSeconds) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {justPlanted && (
              <div className="font-mono-num text-xs border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 w-full">
                {justPlanted}
              </div>
            )}

            {/* Start / Pause / Reset / Skip Break */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-fg)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer hover:opacity-90"
              >
                {running ? (
                  <>
                    <Pause className="w-4 h-4" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />{' '}
                    {phase === 'focus' ? 'Plant & Focus' : 'Start 5m Break'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 border border-[var(--border)] px-3 py-2.5 text-xs hover:border-[var(--border-strong)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>

              {phase === 'break' && (
                <button
                  type="button"
                  onClick={handleSkipBreak}
                  className="inline-flex items-center gap-1.5 border border-[var(--border)] px-3 py-2.5 text-xs hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Skip
                </button>
              )}
            </div>
          </div>

          {/* Duration Presets (25m & 1:30 hr defaults, max 90m) + Custom */}
          <div className="border-t border-[var(--border)] pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-[10px] uppercase tracking-widest text-[var(--fg-muted)]">
                Duration (Max 1:30 hr)
              </span>
              <span className="font-mono-num text-[10px] text-[var(--fg-muted)]">
                +5m break after
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[
                { mins: 15, text: '15m' },
                { mins: 25, text: '25m' },
                { mins: 45, text: '45m' },
                { mins: 90, text: '1:30 hr' },
              ].map((p) => (
                <button
                  key={p.mins}
                  type="button"
                  onClick={() => applyFocusDuration(p.mins)}
                  className={`font-mono-num text-xs py-1.5 border cursor-pointer ${
                    focusMinutes === p.mins && phase === 'focus'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                      : 'border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {p.text}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={MAX_FOCUS_MINUTES}
                value={focusMinutes}
                onChange={(e) => applyFocusDuration(Number(e.target.value))}
                className="flex-1 accent-[var(--accent)] cursor-pointer"
              />
              <div className="flex items-center gap-1 border border-[var(--border)] bg-[var(--surface)] px-2 py-1">
                <input
                  type="number"
                  min={1}
                  max={MAX_FOCUS_MINUTES}
                  value={focusMinutes}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val) && val >= 1) {
                      applyFocusDuration(Math.min(MAX_FOCUS_MINUTES, val));
                    }
                  }}
                  aria-label="Custom focus minutes"
                  className="w-10 bg-transparent font-mono-num text-xs text-right outline-none"
                />
                <span className="font-mono-num text-[10px] text-[var(--fg-muted)]">
                  min
                </span>
              </div>
            </div>

            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Session label (e.g., DSA, Writing, Reading)..."
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs outline-none focus:border-[var(--border-strong)]"
            />
          </div>
        </section>
      </div>

      {/* 25 Forests Progression Codex Modal */}
      <ModalDialog
        open={codexOpen}
        onClose={() => setCodexOpen(false)}
        title="25 Forests & Botanical Unlocks"
        maxWidthClass="max-w-[740px]"
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--fg-muted)]">
            Every 16 trees fills a forest land and unlocks the next biome and its signature tree species. After Forest #25, new lands are procedurally randomized forever.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
            {Array.from({ length: 25 }, (_, i) => i + 1).map((num) => {
              const b = getForestBiome(num);
              const sp = getSpeciesById(b.unlockedSpeciesId);
              const unlocked = num <= highestForestUnlocked;
              return (
                <div
                  key={num}
                  onClick={() => {
                    if (unlocked) {
                      setViewingForestNum(num);
                      setCodexOpen(false);
                    }
                  }}
                  className={`flex items-center justify-between gap-3 p-2.5 border ${
                    unlocked
                      ? 'border-[var(--border-strong)] bg-[var(--bg)] cursor-pointer hover:bg-[var(--surface)]'
                      : 'border-[var(--border)] bg-[var(--surface)] opacity-55'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center shrink-0">
                      {unlocked ? (
                        <PlantIllustration type={sp.id} size={44} showGround={false} />
                      ) : (
                        <Lock className="w-4 h-4 text-[var(--fg-muted)]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                        Forest #{num} · {b.terrain}
                      </div>
                      <div className="text-xs font-semibold truncate">{b.name}</div>
                      <div className="text-[11px] text-[var(--fg-muted)] truncate">
                        Unlocks: {sp.name}
                      </div>
                    </div>
                  </div>
                  {unlocked && (
                    <span className="font-mono-num text-[10px] uppercase border border-[var(--border)] px-1.5 py-0.5 shrink-0">
                      Open
                    </span>
                  )}
                </div>
              );
            })}

            <div className="sm:col-span-2 flex items-center gap-3 p-3 border border-dashed border-[var(--border-strong)] bg-[var(--surface)]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <div className="text-xs">
                <span className="font-semibold">Forest #26+ (Endless Mode):</span>{' '}
                Automatically generates randomized biome names, monochrome terrains, and signature trees forever.
              </div>
            </div>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
