import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Pencil,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { DateInput } from '../components/DateInput';
import { ModalDialog } from '../components/ModalDialog';
import type { Calendar, CalendarEvent, CalendarStyle } from '../types';
import {
  CALENDAR_COLORS,
  encodeCalendarStyle,
  getCalendarPillProps,
  parseCalendarStyle,
  type CalendarColorId,
} from '../utils/calendarColors';
import {
  buildMonthGrid,
  formatMonthYear,
  formatReadableDate,
  todayISO,
} from '../utils/dates';

interface CalendarViewProps {
  calendars: Calendar[];
  events: CalendarEvent[];
  onRefresh: () => Promise<void>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STYLE_OPTIONS: { value: CalendarStyle; label: string }[] = [
  { value: 'solid', label: 'Solid Ink' },
  { value: 'outline', label: 'Outline' },
  { value: 'striped', label: 'Hatched' },
  { value: 'muted', label: 'Muted Bar' },
];

export function CalendarView({ calendars, events, onRefresh }: CalendarViewProps) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayISO());

  // Combined vs Separate calendar mode
  const [viewMode, setViewMode] = useState<'combined' | 'separate'>('combined');
  const [activeCalendarId, setActiveCalendarId] = useState<number | null>(
    calendars[0]?.id ?? null
  );

  // Modals
  const [newCalOpen, setNewCalOpen] = useState(false);
  const [editingCal, setEditingCal] = useState<Calendar | null>(null);
  const [calName, setCalName] = useState('');
  const [calStyle, setCalStyle] = useState<CalendarStyle>('solid');
  const [calColor, setCalColor] = useState<CalendarColorId>('mono');

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayISO());
  const [evCalId, setEvCalId] = useState<number>(calendars[0]?.id ?? 0);
  const [evAllDay, setEvAllDay] = useState(false);
  const [evStart, setEvStart] = useState('09:00');
  const [evEnd, setEvEnd] = useState('10:00');
  const [evNotes, setEvNotes] = useState('');

  const calMap = useMemo(
    () => new Map(calendars.map((c) => [c.id, c])),
    [calendars]
  );

  const effectiveSeparateId =
    activeCalendarId && calMap.has(activeCalendarId)
      ? activeCalendarId
      : calendars[0]?.id ?? null;

  const visibleEvents = useMemo(() => {
    if (viewMode === 'separate') {
      if (effectiveSeparateId == null) return [];
      return events.filter((e) => e.calendar_id === effectiveSeparateId);
    }
    const visibleIds = new Set(calendars.filter((c) => c.visible).map((c) => c.id));
    return events.filter((e) => visibleIds.has(e.calendar_id));
  }, [events, calendars, viewMode, effectiveSeparateId]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of visibleEvents) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [visibleEvents]);

  const monthCells = useMemo(() => buildMonthGrid(year, month), [year, month]);
  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];
  const today = todayISO();

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const openCreateEvent = (dateStr: string) => {
    setEditingEvent(null);
    setEvTitle('');
    setEvDate(dateStr);
    setEvCalId(
      viewMode === 'separate' && effectiveSeparateId
        ? effectiveSeparateId
        : calendars[0]?.id ?? 0
    );
    setEvAllDay(false);
    setEvStart('09:00');
    setEvEnd('10:00');
    setEvNotes('');
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvDate(ev.date);
    setEvCalId(ev.calendar_id);
    setEvAllDay(ev.all_day);
    setEvStart(ev.start_time ?? '09:00');
    setEvEnd(ev.end_time ?? '10:00');
    setEvNotes(ev.notes);
    setEventModalOpen(true);
  };

  const openCreateCalendar = () => {
    setEditingCal(null);
    setCalName('');
    setCalStyle('solid');
    setCalColor('mono');
    setNewCalOpen(true);
  };

  const openEditCalendar = (cal: Calendar) => {
    const parsed = parseCalendarStyle(cal.style);
    setEditingCal(cal);
    setCalName(cal.name);
    setCalStyle(parsed.pattern);
    setCalColor(parsed.color);
    setNewCalOpen(true);
  };

  const handleSaveCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calName.trim()) return;
    const encoded = encodeCalendarStyle(calStyle, calColor);
    if (editingCal) {
      await api.updateCalendar(editingCal.id, {
        name: calName.trim(),
        style: encoded,
      });
    } else {
      const created = await api.createCalendar({
        name: calName.trim(),
        style: encoded,
        visible: true,
      });
      if (viewMode === 'separate') setActiveCalendarId(created.id);
    }
    setCalName('');
    setEditingCal(null);
    setNewCalOpen(false);
    await onRefresh();
  };

  const handleToggleCalendarVisible = async (cal: Calendar) => {
    await api.updateCalendar(cal.id, { visible: !cal.visible });
    await onRefresh();
  };

  const handleDeleteCalendar = async (cal: Calendar) => {
    if (calendars.length <= 1) return;
    await api.deleteCalendar(cal.id);
    await onRefresh();
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evCalId) return;
    const payload = {
      calendar_id: evCalId,
      title: evTitle.trim(),
      date: evDate,
      all_day: evAllDay,
      start_time: evAllDay ? null : evStart || null,
      end_time: evAllDay ? null : evEnd || null,
      notes: evNotes.trim(),
    };
    if (editingEvent) {
      await api.updateEvent(editingEvent.id, payload);
    } else {
      await api.createEvent(payload);
    }
    setSelectedDate(evDate);
    setEventModalOpen(false);
    await onRefresh();
  };

  const handleDeleteEvent = async (id: number) => {
    await api.deleteEvent(id);
    setEventModalOpen(false);
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <span className="font-mono-num text-xs text-[var(--fg-muted)] border border-[var(--border)] px-2 py-0.5">
            {viewMode === 'combined'
              ? 'Combined View'
              : `Separate · ${calMap.get(effectiveSeparateId ?? -1)?.name ?? 'None'}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Combined vs Separate Switcher */}
          <div className="inline-flex border border-[var(--border)] bg-[var(--surface)]">
            <button
              type="button"
              onClick={() => setViewMode('combined')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                viewMode === 'combined'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> Combined
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('separate');
                if (!activeCalendarId && calendars[0]) {
                  setActiveCalendarId(calendars[0].id);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                viewMode === 'separate'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Square className="w-3.5 h-3.5" /> Separate
            </button>
          </div>

          <button
            type="button"
            onClick={() => openCreateEvent(selectedDate)}
            className="inline-flex items-center gap-1.5 bg-[var(--accent)] text-[var(--accent-fg)] px-3 py-1.5 text-xs font-medium cursor-pointer hover:opacity-90"
          >
            <Plus className="w-3.5 h-3.5" /> Event
          </button>
        </div>
      </div>

      {/* 3-Column Layout: Calendars Rail | Month Grid | Selected Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Calendars Rail */}
        <aside className="xl:col-span-3 space-y-4">
          <div className="border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
              <span className="font-mono-num text-[11px] uppercase tracking-wider font-semibold">
                Calendars
              </span>
              <button
                type="button"
                onClick={openCreateCalendar}
                className="inline-flex items-center gap-1 text-xs hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </button>
            </div>

            <div className="p-2 space-y-1">
              {calendars.map((cal) => {
                const isSelectedSeparate =
                  viewMode === 'separate' && effectiveSeparateId === cal.id;
                const isActive =
                  viewMode === 'combined' ? cal.visible : isSelectedSeparate;
                const swatch = getCalendarPillProps(cal.style);
                return (
                  <div
                    key={cal.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 border transition-colors ${
                      isSelectedSeparate
                        ? 'border-[var(--border-strong)] bg-[var(--surface)]'
                        : 'border-transparent hover:bg-[var(--surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (viewMode === 'combined') {
                          handleToggleCalendarVisible(cal);
                        } else {
                          setActiveCalendarId(cal.id);
                        }
                      }}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <span
                        style={swatch.style}
                        className={`w-4 h-4 shrink-0 ${swatch.className} ${
                          isActive ? 'opacity-100' : 'opacity-25'
                        }`}
                      />
                      <span
                        className={`text-sm truncate ${
                          isActive ? 'font-medium' : 'text-[var(--fg-muted)] line-through'
                        }`}
                      >
                        {cal.name}
                      </span>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditCalendar(cal)}
                        aria-label={`Edit ${cal.name} calendar`}
                        title="Edit color & style"
                        className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {calendars.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCalendar(cal)}
                          aria-label={`Delete ${cal.name} calendar`}
                          className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-[var(--border)] px-3.5 py-2 text-[11px] text-[var(--fg-muted)]">
              {viewMode === 'combined'
                ? 'Click calendars above to show or hide them together.'
                : 'Click a calendar to inspect it on its own.'}
            </div>
          </div>

          {/* Selected Day Agenda */}
          <div className="border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
              <span className="font-mono-num text-[11px] uppercase tracking-wider font-semibold">
                {formatReadableDate(selectedDate)}
              </span>
              <button
                type="button"
                onClick={() => openCreateEvent(selectedDate)}
                className="text-xs hover:underline cursor-pointer"
              >
                + Add
              </button>
            </div>
            <div className="p-3 space-y-2">
              {selectedDayEvents.length === 0 ? (
                <p className="text-xs text-[var(--fg-muted)] py-4 text-center">
                  No events on this day.
                </p>
              ) : (
                selectedDayEvents.map((ev) => {
                  const cal = calMap.get(ev.calendar_id);
                  const pill = getCalendarPillProps(cal?.style);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => openEditEvent(ev)}
                      style={pill.style}
                      className={`w-full text-left px-3 py-2 cursor-pointer transition-opacity hover:opacity-85 ${pill.className}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{ev.title}</span>
                        <span className="font-mono-num text-[10px] shrink-0">
                          {ev.all_day ? 'ALL DAY' : ev.start_time ?? ''}
                        </span>
                      </div>
                      <div className="text-[10px] opacity-75 mt-0.5">
                        {cal?.name ?? 'Calendar'}
                        {ev.notes ? ` · ${ev.notes}` : ''}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Month Grid */}
        <div className="xl:col-span-9 border border-[var(--border)] bg-[var(--bg)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div className="text-base font-semibold tracking-tight">
              {formatMonthYear(year, month)}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const d = new Date();
                  setYear(d.getFullYear());
                  setMonth(d.getMonth());
                  setSelectedDate(todayISO());
                }}
                className="border border-[var(--border)] px-2.5 py-1 text-xs hover:border-[var(--border-strong)] cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="border border-[var(--border)] p-1.5 hover:border-[var(--border-strong)] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="border border-[var(--border)] p-1.5 hover:border-[var(--border-strong)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface)]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="font-mono-num text-[10px] uppercase tracking-widest text-[var(--fg-muted)] px-2.5 py-2 border-r last:border-r-0 border-[var(--border)]"
              >
                {day}
              </div>
            ))}
          </div>

          {/* 42 Day Cells */}
          <div className="grid grid-cols-7">
            {monthCells.map((iso) => {
              const cellMonth = Number(iso.slice(5, 7)) - 1;
              const isCurrentMonth = cellMonth === month;
              const isToday = iso === today;
              const isSelected = iso === selectedDate;
              const dayEvents = eventsByDate.get(iso) ?? [];

              return (
                <div
                  key={iso}
                  onClick={() => setSelectedDate(iso)}
                  onDoubleClick={() => openCreateEvent(iso)}
                  className={`min-h-[96px] p-1.5 border-r border-b border-[var(--border)] cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--surface-hover)] ring-1 ring-inset ring-[var(--border-strong)]'
                      : 'hover:bg-[var(--surface)]'
                  } ${!isCurrentMonth ? 'opacity-40' : ''}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`font-mono-num text-[11px] w-6 h-6 flex items-center justify-center ${
                        isToday
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                          : ''
                      }`}
                    >
                      {Number(iso.slice(8, 10))}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => {
                      const cal = calMap.get(ev.calendar_id);
                      const pill = getCalendarPillProps(cal?.style);
                      return (
                        <div
                          key={ev.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditEvent(ev);
                          }}
                          style={pill.style}
                          className={`px-1.5 py-0.5 text-[10px] truncate ${pill.className}`}
                          title={`${ev.title} (${cal?.name ?? ''})`}
                        >
                          {!ev.all_day && ev.start_time ? `${ev.start_time} ` : ''}
                          {ev.title}
                        </div>
                      );
                    })}
                    {dayEvents.length > 3 && (
                      <div className="font-mono-num text-[10px] text-[var(--fg-muted)] px-1">
                        +{dayEvents.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Create / Edit Calendar Modal */}
      <ModalDialog
        open={newCalOpen}
        onClose={() => setNewCalOpen(false)}
        title={editingCal ? 'Edit Calendar' : 'New Calendar'}
      >
        <form onSubmit={handleSaveCalendar} className="space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1.5">
              Calendar Name
            </label>
            <input
              type="text"
              required
              autoFocus
              value={calName}
              onChange={(e) => setCalName(e.target.value)}
              placeholder="e.g., Health, Side Project, Travel"
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1.5">
              Color (7 Options)
            </label>
            <div className="grid grid-cols-7 gap-1.5">
              {CALENDAR_COLORS.map((c) => {
                const selected = calColor === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCalColor(c.id)}
                    title={c.label}
                    aria-label={c.label}
                    className={`flex flex-col items-center gap-1 border py-2 px-1 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[var(--border-strong)] bg-[var(--surface-hover)]'
                        : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 block border border-[var(--border)]"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="font-mono-num text-[9px] text-[var(--fg-muted)]">
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1.5">
              Pattern Style
            </label>
            <div className="grid grid-cols-2 gap-2">
              {STYLE_OPTIONS.map((opt) => {
                const preview = getCalendarPillProps(
                  encodeCalendarStyle(opt.value, calColor)
                );
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCalStyle(opt.value)}
                    className={`flex items-center gap-2.5 border px-3 py-2 text-xs cursor-pointer ${
                      calStyle === opt.value
                        ? 'border-[var(--border-strong)] bg-[var(--surface-hover)] font-semibold'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <span
                      style={preview.style}
                      className={`w-4 h-4 ${preview.className}`}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewCalOpen(false)}
              className="border border-[var(--border)] px-3.5 py-1.5 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-1.5 text-xs font-medium cursor-pointer"
            >
              {editingCal ? 'Save Changes' : 'Create Calendar'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Create / Edit Event Modal */}
      <ModalDialog
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEvent ? 'Edit Event' : 'New Event'}
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1">
              Title
            </label>
            <input
              type="text"
              required
              autoFocus
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title"
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider mb-1">
                Calendar
              </label>
              <select
                value={evCalId}
                onChange={(e) => setEvCalId(Number(e.target.value))}
                className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
              >
                {calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider mb-1">
                Date (dd/mm/yyyy)
              </label>
              <DateInput
                value={evDate}
                onChange={setEvDate}
                required
                ariaLabel="Event date"
                className="w-full"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={evAllDay}
              onChange={(e) => setEvAllDay(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            All-day event
          </label>

          {!evAllDay && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              value={evNotes}
              onChange={(e) => setEvNotes(e.target.value)}
              placeholder="Optional details..."
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)] resize-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {editingEvent ? (
              <button
                type="button"
                onClick={() => handleDeleteEvent(editingEvent.id)}
                className="inline-flex items-center gap-1.5 border border-[var(--border)] px-3 py-1.5 text-xs hover:border-[var(--border-strong)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="border border-[var(--border)] px-3.5 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-1.5 text-xs font-medium cursor-pointer"
              >
                {editingEvent ? 'Save Changes' : 'Add Event'}
              </button>
            </div>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
