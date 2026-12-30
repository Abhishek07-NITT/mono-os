export type CalendarStyle = 'solid' | 'outline' | 'striped' | 'muted';

export interface Calendar {
  id: number;
  name: string;
  /** Stored as "solid" or "solid:cobalt", "outline:emerald", etc. */
  style: string;
  visible: boolean;
  created_at: string;
}

export interface CalendarEvent {
  id: number;
  calendar_id: number;
  title: string;
  date: string; // YYYY-MM-DD
  start_time: string | null;
  end_time: string | null;
  all_day: boolean;
  notes: string;
  created_at: string;
}

export type Priority = 'p1' | 'p2' | 'p3';

export interface Todo {
  id: number;
  title: string;
  completed: boolean;
  priority: Priority;
  due_date: string | null;
  tag: string;
  notes: string;
  created_at: string;
}

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
}

export type GoalStatus = 'active' | 'completed' | 'paused';

export interface Goal {
  id: number;
  title: string;
  description: string;
  category: string;
  target_date: string | null;
  status: GoalStatus;
  progress: number;
  milestones: Milestone[];
  created_at: string;
}

export interface Habit {
  id: number;
  name: string;
  description: string;
  archived: boolean;
  created_at: string;
}

export interface HabitLog {
  id: number;
  habit_id: number;
  date: string;
  completed: boolean;
}

export interface DailyLog {
  date: string;
  mood: number | null;
  energy: number | null;
  focus_minutes: number;
  highlight: string;
  reflection: string;
}

export interface NoteFolder {
  id: number;
  name: string;
  created_at: string;
}

export interface Note {
  id: number;
  title: string;
  content: string;
  folder: string;
  tags: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Scratchpad {
  content: string;
  updated_at: string;
}

export interface AISettings {
  has_api_key: boolean;
  key_source: 'env' | 'saved' | 'none';
  model: string;
  available_models: string[];
}

export interface ExecutedAction {
  tool: string;
  summary: string;
  ok: boolean;
}

export interface ChatResponse {
  reply: string;
  interaction_id: string | null;
  actions: ExecutedAction[];
  model: string;
  api_calls: number;
  total_tokens: number | null;
}

export interface AuthUser {
  email: string;
  name: string;
  picture: string;
}

export interface AuthStatus {
  authenticated: boolean;
  google_client_id: string;
  allowed_email: string;
  user: AuthUser | null;
}

export type PlantType = string;

export interface FocusSession {
  id: number;
  date: string;
  duration_minutes: number;
  plant_type: PlantType;
  label: string;
  completed_at: string;
}

export interface TodoAnalytics {
  total_created: number;
  active_open: number;
  active_completed: number;
  archived_completed: number;
  archived_incomplete: number;
  total_completed_ever: number;
}

export type NavSection =
  | 'today'
  | 'calendar'
  | 'todos'
  | 'goals'
  | 'tracker'
  | 'focus'
  | 'notes'
  | 'settings';
