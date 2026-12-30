import type {
  Calendar,
  CalendarEvent,
  DailyLog,
  FocusSession,
  Goal,
  Habit,
  HabitLog,
  Note,
  NoteFolder,
  Todo,
} from '../types';

const CACHE_KEY = 'mono-workspace-cache-v1';

export interface WorkspaceCache {
  calendars: Calendar[];
  events: CalendarEvent[];
  todos: Todo[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  dailyLogs: DailyLog[];
  focusSessions: FocusSession[];
  noteFolders: NoteFolder[];
  notes: Note[];
  scratchpad: string;
  cachedAt: number;
}

export function loadWorkspaceCache(): WorkspaceCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceCache;
    if (!parsed || !Array.isArray(parsed.calendars)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveWorkspaceCache(data: Omit<WorkspaceCache, 'cachedAt'>): void {
  try {
    const payload: WorkspaceCache = { ...data, cachedAt: Date.now() };
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function clearWorkspaceCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
