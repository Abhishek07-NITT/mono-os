import { useEffect, useMemo, useState } from 'react';
import { Check, Flame, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { DateInput } from '../components/DateInput';
import type { DailyLog, Habit, HabitLog } from '../types';
import {
  addDays,
  formatDDMM,
  formatDDMMYYYY,
  formatReadableDate,
  getLastNDays,
  todayISO,
} from '../utils/dates';

interface TrackerViewProps {
  habits: Habit[];
  habitLogs: HabitLog[];
  dailyLogs: DailyLog[];
  onRefresh: () => Promise<void>;
}

export function TrackerView({
  habits,
  habitLogs,
  dailyLogs,
  onRefresh,
}: TrackerViewProps) {
  const today = todayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const [newHabitName, setNewHabitName] = useState('');

  const last7 = useMemo(() => getLastNDays(7, today), [today]);
  const last28 = useMemo(() => getLastNDays(28, today), [today]);

  const completedSet = useMemo(() => {
    const s = new Set<string>();
    for (const l of habitLogs) {
      if (l.completed) s.add(`${l.habit_id}:${l.date}`);
    }
    return s;
  }, [habitLogs]);

  const dailyLogMap = useMemo(
    () => new Map(dailyLogs.map((d) => [d.date, d])),
    [dailyLogs]
  );

  const currentLog = dailyLogMap.get(selectedDate);
  const [mood, setMood] = useState<number | null>(currentLog?.mood ?? null);
  const [energy, setEnergy] = useState<number | null>(currentLog?.energy ?? null);
  const [focusMinutes, setFocusMinutes] = useState<number>(
    currentLog?.focus_minutes ?? 0
  );
  const [highlight, setHighlight] = useState(currentLog?.highlight ?? '');
  const [reflection, setReflection] = useState(currentLog?.reflection ?? '');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    const log = dailyLogMap.get(selectedDate);
    setMood(log?.mood ?? null);
    setEnergy(log?.energy ?? null);
    setFocusMinutes(log?.focus_minutes ?? 0);
    setHighlight(log?.highlight ?? '');
    setReflection(log?.reflection ?? '');
  }, [selectedDate, dailyLogMap]);

  const getStreak = (habitId: number): number => {
    let streak = 0;
    let cursor = today;
    if (!completedSet.has(`${habitId}:${cursor}`)) {
      cursor = addDays(cursor, -1);
    }
    while (completedSet.has(`${habitId}:${cursor}`)) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  };

  const handleToggle = async (habitId: number, dateStr: string) => {
    const key = `${habitId}:${dateStr}`;
    await api.toggleHabitLog({
      habit_id: habitId,
      date: dateStr,
      completed: !completedSet.has(key),
    });
    await onRefresh();
  };

  const handleAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    await api.createHabit({ name: newHabitName.trim() });
    setNewHabitName('');
    await onRefresh();
  };

  const handleDeleteHabit = async (id: number) => {
    await api.deleteHabit(id);
    await onRefresh();
  };

  const handleSaveDailyLog = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.upsertDailyLog(selectedDate, {
      mood,
      energy,
      focus_minutes: focusMinutes,
      highlight,
      reflection,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Daily Tracker</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-1">
            Track daily habits, streaks, energy, focus minutes, and short reflections.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="font-mono-num text-xs text-[var(--fg-muted)]">
            Check-in Date:
          </label>
          <DateInput
            value={selectedDate}
            max={today}
            required
            onChange={setSelectedDate}
            ariaLabel="Check-in date"
            className="w-36"
          />
        </div>
      </div>

      {/* 7-Day Habit Matrix */}
      <section className="border border-[var(--border)] bg-[var(--bg)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[var(--fg-muted)]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider">
              7-Day Habit Grid
            </h2>
          </div>

          <form onSubmit={handleAddHabit} className="flex gap-2">
            <input
              type="text"
              value={newHabitName}
              onChange={(e) => setNewHabitName(e.target.value)}
              placeholder="New habit..."
              className="border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs outline-none w-44"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 bg-[var(--accent)] text-[var(--accent-fg)] px-2.5 py-1 text-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface)]">
                <th className="py-2.5 px-4 text-xs font-medium text-[var(--fg-muted)]">
                  Habit
                </th>
                {last7.map((d) => (
                  <th
                    key={d}
                    className={`py-2.5 px-2 text-center font-mono-num text-[10px] uppercase ${
                      d === today ? 'font-bold text-[var(--fg)]' : 'text-[var(--fg-muted)]'
                    }`}
                  >
                    <div>{formatDDMM(d)}</div>
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                  Streak
                </th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {habits.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="py-10 text-center text-xs text-[var(--fg-muted)]"
                  >
                    No habits yet. Add your first habit above.
                  </td>
                </tr>
              ) : (
                habits.map((h) => (
                  <tr key={h.id} className="hover:bg-[var(--surface)]">
                    <td className="py-3 px-4 text-sm font-medium">{h.name}</td>
                    {last7.map((d) => {
                      const done = completedSet.has(`${h.id}:${d}`);
                      return (
                        <td key={d} className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggle(h.id, d)}
                            aria-label={`${h.name} on ${d}`}
                            className={`w-7 h-7 mx-auto border flex items-center justify-center cursor-pointer transition-colors ${
                              done
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                                : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            {done && <Check className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-3 px-3 text-right font-mono-num text-xs font-semibold">
                      {getStreak(h.id)}d
                    </td>
                    <td className="py-3 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteHabit(h.id)}
                        aria-label={`Delete ${h.name}`}
                        className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 2-col: 28-Day Monochrome Heatmap + Daily Check-in */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 28-Day Consistency Heatmap */}
        <section className="lg:col-span-5 border border-[var(--border)] bg-[var(--bg)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider">
              28-Day Consistency
            </h2>
            <span className="font-mono-num text-[10px] text-[var(--fg-muted)]">
              Click a day to inspect
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {last28.map((d) => {
              const total = habits.length || 1;
              const count = habits.filter((h) => completedSet.has(`${h.id}:${d}`)).length;
              const ratio = count / total;
              const opacity =
                count === 0 ? 0.06 : ratio < 0.4 ? 0.25 : ratio < 0.75 ? 0.55 : 1;
              const isSelected = d === selectedDate;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  title={`${formatDDMMYYYY(d)}: ${count}/${habits.length} habits`}
                  className={`aspect-square border flex flex-col items-center justify-center cursor-pointer transition-transform ${
                    isSelected
                      ? 'border-[var(--border-strong)] ring-1 ring-[var(--border-strong)]'
                      : 'border-[var(--border)]'
                  }`}
                  style={{
                    backgroundColor: `color-mix(in srgb, var(--accent) ${Math.round(
                      opacity * 100
                    )}%, var(--bg))`,
                    color: opacity > 0.5 ? 'var(--accent-fg)' : 'var(--fg)',
                  }}
                >
                  <span className="font-mono-num text-[10px]">{d.slice(8)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono-num text-[var(--fg-muted)] pt-2 border-t border-[var(--border)]">
            <span>Less</span>
            <div className="flex items-center gap-1">
              {[6, 25, 55, 100].map((pct) => (
                <span
                  key={pct}
                  className="w-3.5 h-3.5 border border-[var(--border)]"
                  style={{
                    backgroundColor: `color-mix(in srgb, var(--accent) ${pct}%, var(--bg))`,
                  }}
                />
              ))}
            </div>
            <span>More</span>
          </div>
        </section>

        {/* Daily Check-in & Reflection */}
        <section className="lg:col-span-7 border border-[var(--border)] bg-[var(--bg)] p-5">
          <form onSubmit={handleSaveDailyLog} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider">
                Daily Check-In · {formatReadableDate(selectedDate)}
              </h2>
              {savedToast && (
                <span className="font-mono-num text-[10px] uppercase">Saved</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--fg-muted)] mb-1.5">
                  Mood (1–5)
                </div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMood(n)}
                      className={`w-8 h-8 font-mono-num text-xs border cursor-pointer ${
                        mood === n
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-bold'
                          : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--fg-muted)] mb-1.5">
                  Energy (1–5)
                </div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setEnergy(n)}
                      className={`w-8 h-8 font-mono-num text-xs border cursor-pointer ${
                        energy === n
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-bold'
                          : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[var(--fg-muted)] mb-1.5">
                  Focus Minutes
                </label>
                <input
                  type="number"
                  min={0}
                  max={960}
                  value={focusMinutes}
                  onChange={(e) => setFocusMinutes(Number(e.target.value) || 0)}
                  className="w-full h-8 border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono-num text-xs outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--fg-muted)] mb-1">
                Win / Highlight of the Day
              </label>
              <input
                type="text"
                value={highlight}
                onChange={(e) => setHighlight(e.target.value)}
                placeholder="One sentence on what mattered most today..."
                className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--fg-muted)] mb-1">
                Reflection
              </label>
              <textarea
                rows={3}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="What worked? What will you adjust tomorrow?"
                className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)] resize-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Save Check-In
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
