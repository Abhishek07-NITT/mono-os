import type {
  AISettings,
  AuthStatus,
  Calendar,
  CalendarEvent,
  CalendarStyle,
  ChatResponse,
  DailyLog,
  FocusSession,
  Goal,
  GoalStatus,
  Habit,
  HabitLog,
  Milestone,
  Note,
  NoteFolder,
  PlantType,
  Priority,
  Scratchpad,
  Todo,
  TodoAnalytics,
} from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  // Google Auth
  getAuthStatus: () => request<AuthStatus>('/api/auth/me'),
  loginWithGoogle: (credential: string) =>
    request<AuthStatus>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Calendars
  getCalendars: () => request<Calendar[]>('/api/calendars'),
  createCalendar: (data: { name: string; style: CalendarStyle; visible?: boolean }) =>
    request<Calendar>('/api/calendars', { method: 'POST', body: JSON.stringify(data) }),
  updateCalendar: (id: number, data: Partial<Pick<Calendar, 'name' | 'style' | 'visible'>>) =>
    request<Calendar>(`/api/calendars/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteCalendar: (id: number) =>
    request<void>(`/api/calendars/${id}`, { method: 'DELETE' }),

  // Events
  getEvents: (params?: { calendar_id?: number; start_date?: string; end_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.calendar_id != null) qs.set('calendar_id', String(params.calendar_id));
    if (params?.start_date) qs.set('start_date', params.start_date);
    if (params?.end_date) qs.set('end_date', params.end_date);
    const q = qs.toString();
    return request<CalendarEvent[]>(`/api/events${q ? `?${q}` : ''}`);
  },
  createEvent: (data: {
    calendar_id: number;
    title: string;
    date: string;
    start_time?: string | null;
    end_time?: string | null;
    all_day?: boolean;
    notes?: string;
  }) => request<CalendarEvent>('/api/events', { method: 'POST', body: JSON.stringify(data) }),
  updateEvent: (id: number, data: Partial<Omit<CalendarEvent, 'id' | 'created_at'>>) =>
    request<CalendarEvent>(`/api/events/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteEvent: (id: number) =>
    request<void>(`/api/events/${id}`, { method: 'DELETE' }),

  // Todos
  getTodos: () => request<Todo[]>('/api/todos'),
  createTodo: (data: {
    title: string;
    priority?: Priority;
    due_date?: string | null;
    tag?: string;
    notes?: string;
  }) => request<Todo>('/api/todos', { method: 'POST', body: JSON.stringify(data) }),
  updateTodo: (id: number, data: Partial<Omit<Todo, 'id' | 'created_at'>>) =>
    request<Todo>(`/api/todos/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTodo: (id: number) => request<void>(`/api/todos/${id}`, { method: 'DELETE' }),
  deleteCompletedTodos: () =>
    request<{ archived_count: number }>('/api/todos/completed', { method: 'DELETE' }),
  getTodoAnalytics: () => request<TodoAnalytics>('/api/analytics/todos'),

  // Goals
  getGoals: () => request<Goal[]>('/api/goals'),
  createGoal: (data: {
    title: string;
    description?: string;
    category?: string;
    target_date?: string | null;
    status?: GoalStatus;
    progress?: number;
    milestones?: Milestone[];
  }) => request<Goal>('/api/goals', { method: 'POST', body: JSON.stringify(data) }),
  updateGoal: (id: number, data: Partial<Omit<Goal, 'id' | 'created_at'>>) =>
    request<Goal>(`/api/goals/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteGoal: (id: number) => request<void>(`/api/goals/${id}`, { method: 'DELETE' }),

  // Habits & Daily Logs
  getHabits: (includeArchived = false) =>
    request<Habit[]>(`/api/habits${includeArchived ? '?include_archived=true' : ''}`),
  createHabit: (data: { name: string; description?: string }) =>
    request<Habit>('/api/habits', { method: 'POST', body: JSON.stringify(data) }),
  updateHabit: (id: number, data: Partial<Pick<Habit, 'name' | 'description' | 'archived'>>) =>
    request<Habit>(`/api/habits/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteHabit: (id: number) => request<void>(`/api/habits/${id}`, { method: 'DELETE' }),

  getHabitLogs: (start_date?: string, end_date?: string) => {
    const qs = new URLSearchParams();
    if (start_date) qs.set('start_date', start_date);
    if (end_date) qs.set('end_date', end_date);
    const q = qs.toString();
    return request<HabitLog[]>(`/api/habit-logs${q ? `?${q}` : ''}`);
  },
  toggleHabitLog: (data: { habit_id: number; date: string; completed: boolean }) =>
    request<HabitLog>('/api/habit-logs/toggle', { method: 'POST', body: JSON.stringify(data) }),

  getDailyLogs: (start_date?: string, end_date?: string) => {
    const qs = new URLSearchParams();
    if (start_date) qs.set('start_date', start_date);
    if (end_date) qs.set('end_date', end_date);
    const q = qs.toString();
    return request<DailyLog[]>(`/api/daily-logs${q ? `?${q}` : ''}`);
  },
  upsertDailyLog: (date: string, data: Partial<Omit<DailyLog, 'date'>>) =>
    request<DailyLog>(`/api/daily-logs/${date}`, { method: 'PUT', body: JSON.stringify(data) }),
  getFocusSessions: () => request<FocusSession[]>('/api/focus/sessions'),
  logFocusSession: (
    date: string,
    minutes: number,
    plant_type?: PlantType,
    label = ''
  ) =>
    request<FocusSession>('/api/focus/log', {
      method: 'POST',
      body: JSON.stringify({ date, minutes, plant_type, label }),
    }),

  // Note Folders & Notes
  getNoteFolders: () => request<NoteFolder[]>('/api/note-folders'),
  createNoteFolder: (name: string) =>
    request<NoteFolder>('/api/note-folders', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  renameNoteFolder: (id: number, name: string) =>
    request<NoteFolder>(`/api/note-folders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  deleteNoteFolder: (id: number) =>
    request<void>(`/api/note-folders/${id}`, { method: 'DELETE' }),

  getNotes: () => request<Note[]>('/api/notes'),
  createNote: (data: {
    title: string;
    content?: string;
    folder?: string;
    tags?: string;
    pinned?: boolean;
  }) => request<Note>('/api/notes', { method: 'POST', body: JSON.stringify(data) }),
  updateNote: (id: number, data: Partial<Omit<Note, 'id' | 'created_at' | 'updated_at'>>) =>
    request<Note>(`/api/notes/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteNote: (id: number) => request<void>(`/api/notes/${id}`, { method: 'DELETE' }),

  // Scratchpad
  getScratchpad: () => request<Scratchpad>('/api/scratchpad'),
  updateScratchpad: (content: string) =>
    request<Scratchpad>('/api/scratchpad', {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),

  // Export
  exportAll: () => request<Record<string, unknown>>('/api/export'),

  // AI Settings & Chat
  getAISettings: () => request<AISettings>('/api/settings/ai'),
  updateAISettings: (data: { api_key?: string; model?: string }) =>
    request<AISettings>('/api/settings/ai', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  sendChat: (
    message: string,
    previous_interaction_id?: string | null,
    history: { role: 'user' | 'assistant'; text: string }[] = []
  ) =>
    request<ChatResponse>('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        message,
        previous_interaction_id: previous_interaction_id ?? null,
        history,
      }),
    }),
  transcribeAudio: (audio_base64: string, mime_type: string) =>
    request<{ text: string; model: string }>('/api/chat/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audio_base64, mime_type }),
    }),
};
