import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckSquare,
  Flame,
  Plus,
  Target,
} from 'lucide-react';
import { api } from '../api';
import type {
  Calendar,
  CalendarEvent,
  DailyLog,
  Goal,
  Habit,
  HabitLog,
  NavSection,
  Todo,
} from '../types';
import { getCalendarPillProps } from '../utils/calendarColors';
import { formatReadableDate, todayISO } from '../utils/dates';

interface TodayViewProps {
  calendars: Calendar[];
  events: CalendarEvent[];
  todos: Todo[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  dailyLogs: DailyLog[];
  scratchpad: string;
  onScratchpadChange: (val: string) => void;
  onNavigate: (section: NavSection) => void;
  onRefresh: () => Promise<void>;
}

export function TodayView({
  calendars,
  events,
  todos,
  goals,
  habits,
  habitLogs,
  dailyLogs,
  scratchpad,
  onScratchpadChange,
  onNavigate,
  onRefresh,
}: TodayViewProps) {
  const today = todayISO();
  const [quickTodo, setQuickTodo] = useState('');
  const [padDraft, setPadDraft] = useState(scratchpad);
  const [padSaved, setPadSaved] = useState(true);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPadDraft(scratchpad);
  }, [scratchpad]);

  const calMap = new Map(calendars.map((c) => [c.id, c]));
  const todayEvents = events.filter((e) => e.date === today);
  const openTodos = todos.filter((t) => !t.completed);
  const focusTodos = openTodos
    .filter((t) => !t.due_date || t.due_date <= today || t.priority === 'p1')
    .slice(0, 6);

  const todayHabitDone = new Set(
    habitLogs.filter((l) => l.date === today && l.completed).map((l) => l.habit_id)
  );
  const todayLog = dailyLogs.find((d) => d.date === today);
  const activeGoals = goals.filter((g) => g.status === 'active').slice(0, 3);

  const handleQuickAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTodo.trim();
    if (!title) return;
    setQuickTodo('');
    await api.createTodo({ title, priority: 'p2', due_date: today });
    await onRefresh();
  };

  const handleToggleTodo = async (todo: Todo) => {
    await api.updateTodo(todo.id, { completed: !todo.completed });
    await onRefresh();
  };

  const handleToggleHabit = async (habitId: number) => {
    const isDone = todayHabitDone.has(habitId);
    await api.toggleHabitLog({ habit_id: habitId, date: today, completed: !isDone });
    await onRefresh();
  };

  const handleScratchpadEdit = (value: string) => {
    setPadDraft(value);
    setPadSaved(false);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      await api.updateScratchpad(value);
      onScratchpadChange(value);
      setPadSaved(true);
    }, 500);
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <div className="font-mono-num text-[11px] uppercase tracking-widest text-[var(--fg-muted)]">
            {formatReadableDate(today)}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">Today</h1>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="border border-[var(--border)] px-3.5 py-2 bg-[var(--surface)]">
            <div className="font-mono-num text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
              Events
            </div>
            <div className="font-mono-num text-lg font-semibold mt-0.5">
              {todayEvents.length}
            </div>
          </div>
          <div className="border border-[var(--border)] px-3.5 py-2 bg-[var(--surface)]">
            <div className="font-mono-num text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
              Open ToDos
            </div>
            <div className="font-mono-num text-lg font-semibold mt-0.5">
              {openTodos.length}
            </div>
          </div>
          <div className="border border-[var(--border)] px-3.5 py-2 bg-[var(--surface)]">
            <div className="font-mono-num text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
              Habits
            </div>
            <div className="font-mono-num text-lg font-semibold mt-0.5">
              {todayHabitDone.size}/{habits.length}
            </div>
          </div>
          <div className="border border-[var(--border)] px-3.5 py-2 bg-[var(--surface)]">
            <div className="font-mono-num text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
              Focus
            </div>
            <div className="font-mono-num text-lg font-semibold mt-0.5">
              {todayLog?.focus_minutes ?? 0}m
            </div>
          </div>
        </div>
      </div>

      {/* Main 12-col Swiss Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Schedule + Goals */}
        <div className="lg:col-span-5 space-y-6">
          {/* Today's Schedule */}
          <section className="border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[var(--fg-muted)]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider">
                  Schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Calendar <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-4 space-y-2">
              {todayEvents.length === 0 ? (
                <p className="text-xs text-[var(--fg-muted)] py-4 text-center">
                  No events scheduled for today.
                </p>
              ) : (
                todayEvents.map((ev) => {
                  const cal = calMap.get(ev.calendar_id);
                  const pill = getCalendarPillProps(cal?.style);
                  return (
                    <div
                      key={ev.id}
                      style={pill.style}
                      className={`px-3 py-2 flex items-center justify-between gap-2 ${pill.className}`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{ev.title}</div>
                        <div className="text-[11px] opacity-75">
                          {cal?.name ?? 'Calendar'}
                        </div>
                      </div>
                      <div className="font-mono-num text-[11px] shrink-0">
                        {ev.all_day
                          ? 'ALL DAY'
                          : `${ev.start_time ?? ''}${ev.end_time ? `–${ev.end_time}` : ''}`}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Active Goals */}
          <section className="border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[var(--fg-muted)]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider">
                  Active Goals
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                All Goals <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              {activeGoals.length === 0 ? (
                <p className="text-xs text-[var(--fg-muted)] py-3 text-center">
                  No active goals yet.
                </p>
              ) : (
                activeGoals.map((g) => (
                  <div key={g.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">{g.title}</span>
                      <span className="font-mono-num text-xs font-semibold">
                        {g.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[var(--surface-hover)] border border-[var(--border)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all"
                        style={{ width: `${g.progress}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Priority ToDos + Daily Habits + Scratchpad */}
        <div className="lg:col-span-7 space-y-6">
          {/* Priority ToDos */}
          <section className="border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-[var(--fg-muted)]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider">
                  Focus ToDos
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('todos')}
                className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                All ToDos <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <form onSubmit={handleQuickAddTodo} className="flex gap-2">
                <input
                  type="text"
                  value={quickTodo}
                  onChange={(e) => setQuickTodo(e.target.value)}
                  placeholder="Add a task for today..."
                  className="flex-1 border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm outline-none focus:border-[var(--border-strong)]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 bg-[var(--accent)] text-[var(--accent-fg)] px-3 py-1.5 text-xs font-medium cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </form>

              <div className="divide-y divide-[var(--border)]">
                {focusTodos.length === 0 ? (
                  <p className="text-xs text-[var(--fg-muted)] py-4 text-center">
                    All clear for today.
                  </p>
                ) : (
                  focusTodos.map((t) => (
                    <div
                      key={t.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTodo(t)}
                        className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer group"
                      >
                        <span className="w-4 h-4 border border-[var(--border-strong)] flex items-center justify-center shrink-0 group-hover:bg-[var(--surface-hover)]">
                          {t.completed && <Check className="w-3 h-3" />}
                        </span>
                        <span className="text-sm truncate">{t.title}</span>
                      </button>
                      <span
                        className={`font-mono-num text-[10px] uppercase px-1.5 py-0.5 border shrink-0 ${
                          t.priority === 'p1'
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                            : 'border-[var(--border)] text-[var(--fg-muted)]'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Daily Habits Quick Check + Scratchpad */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="border border-[var(--border)] bg-[var(--bg)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[var(--fg-muted)]" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider">
                    Daily Habits
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tracker')}
                  className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                >
                  Tracker <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-4 space-y-2">
                {habits.length === 0 ? (
                  <p className="text-xs text-[var(--fg-muted)] py-3 text-center">
                    No habits configured.
                  </p>
                ) : (
                  habits.map((h) => {
                    const done = todayHabitDone.has(h.id);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => handleToggleHabit(h.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 border text-left text-xs transition-colors cursor-pointer ${
                          done
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-medium'
                            : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span className="truncate">{h.name}</span>
                        <span className="font-mono-num text-[10px] uppercase shrink-0 ml-2">
                          {done ? 'DONE' : 'TODO'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Quick Scratchpad */}
            <section className="border border-[var(--border)] bg-[var(--bg)] flex flex-col">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider">
                  Scratchpad
                </h2>
                <span className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                  {padSaved ? 'Saved' : 'Saving...'}
                </span>
              </div>
              <textarea
                value={padDraft}
                onChange={(e) => handleScratchpadEdit(e.target.value)}
                placeholder="Brain dump, quick notes, phone numbers..."
                className="flex-1 min-h-[168px] w-full resize-none bg-transparent p-4 text-sm leading-relaxed outline-none placeholder:text-[var(--fg-muted)]"
              />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
