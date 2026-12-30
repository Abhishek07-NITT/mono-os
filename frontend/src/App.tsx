import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  CalendarDays,
  CheckSquare,
  FileText,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Target,
  Trees,
  X,
} from 'lucide-react';
import { api } from './api';
import { AiChatDrawer } from './components/AiChatDrawer';
import { GeminiStarIcon } from './components/GeminiStarIcon';
import { LoginScreen } from './components/LoginScreen';
import type {
  AuthStatus,
  Calendar,
  CalendarEvent,
  DailyLog,
  FocusSession,
  Goal,
  Habit,
  HabitLog,
  NavSection,
  Note,
  NoteFolder,
  Todo,
} from './types';
import { CalendarView } from './views/CalendarView';
import { FocusForestView } from './views/FocusForestView';
import { GoalsView } from './views/GoalsView';
import { NotesView } from './views/NotesView';
import { SettingsView } from './views/SettingsView';
import { TodayView } from './views/TodayView';
import { TodosView } from './views/TodosView';
import { TrackerView } from './views/TrackerView';

class PageErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="border border-[var(--border-strong)] p-6 space-y-3 max-w-md mx-auto mt-12">
          <div className="font-mono-num text-xs uppercase font-semibold">
            View Error
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            {this.state.error.message || 'Something went wrong rendering this page.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs cursor-pointer"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const NAV_ITEMS: { id: Exclude<NavSection, 'settings'>; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'today', label: 'Today', icon: LayoutDashboard },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'todos', label: 'ToDos', icon: CheckSquare },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'tracker', label: 'Daily Tracker', icon: Flame },
  { id: 'focus', label: 'Focus Forest', icon: Trees },
  { id: 'notes', label: 'Notes Vault', icon: FileText },
];

const VALID_SECTIONS: NavSection[] = [
  'today',
  'calendar',
  'todos',
  'goals',
  'tracker',
  'focus',
  'notes',
  'settings',
];

function sectionFromPath(pathname: string): NavSection {
  const seg = pathname.replace(/^\/+|\/+$/g, '').split('/')[0] as NavSection;
  return VALID_SECTIONS.includes(seg) ? seg : 'today';
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [section, setSection] = useState<NavSection>(() =>
    sectionFromPath(window.location.pathname)
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mono-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);

  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [noteFolders, setNoteFolders] = useState<NoteFolder[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [scratchpad, setScratchpad] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Clean up any old workspace cache key from earlier version
  useEffect(() => {
    try {
      localStorage.removeItem('mono-workspace-cache-v1');
    } catch {
      // ignore
    }
  }, []);

  const navigate = useCallback(
    (next: NavSection) => {
      if (next === 'notes' && section !== 'notes') {
        setSelectedNoteId(null);
      }
      setSection(next);
      setMobileNavOpen(false);
      const targetPath = `/${next}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ section: next }, '', targetPath);
      }
    },
    [section]
  );

  // Keep URL and browser back/forward buttons in sync
  useEffect(() => {
    const onPopState = () => {
      setSection(sectionFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    if (window.location.pathname === '/') {
      window.history.replaceState({ section: 'today' }, '', '/today');
    }
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [cals, evs, tds, gls, hbs, hlogs, dlogs, fsess, nfolders, nts, pad] =
        await Promise.all([
          api.getCalendars(),
          api.getEvents(),
          api.getTodos(),
          api.getGoals(),
          api.getHabits(true),
          api.getHabitLogs(),
          api.getDailyLogs(),
          api.getFocusSessions(),
          api.getNoteFolders(),
          api.getNotes(),
          api.getScratchpad(),
        ]);
      setCalendars(cals);
      setEvents(evs);
      setTodos(tds);
      setGoals(gls);
      setHabits(hbs);
      setHabitLogs(hlogs);
      setDailyLogs(dlogs);
      setFocusSessions(fsess);
      setNoteFolders(nfolders);
      setNotes(nts);
      setScratchpad(pad.content);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to backend');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api
      .getAuthStatus()
      .then((status) => {
        setAuthStatus(status);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to connect to backend');
      })
      .finally(() => {
        setAuthLoading(false);
      });
  }, []);

  useEffect(() => {
    if (authStatus?.authenticated) {
      setLoading(true);
      refreshAll();
    }
  }, [authStatus?.authenticated, refreshAll]);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mono-sidebar-collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await api.logout();
    setChatOpen(false);
    setAuthStatus((prev) =>
      prev ? { ...prev, authenticated: false, user: null } : null
    );
  };

  // Global Cmd+J / Ctrl+J shortcut to toggle AI Chat drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setChatOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openTodoCount = todos.filter((t) => !t.completed).length;

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--fg-muted)] font-mono-num text-xs uppercase tracking-widest">
        Checking access...
      </div>
    );
  }

  if (authStatus && !authStatus.authenticated) {
    return (
      <LoginScreen
        authStatus={authStatus}
        onAuthenticated={(next) => setAuthStatus(next)}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Collapsible Fixed-Height Sidebar */}
      <aside
        className={`hidden md:flex md:sticky md:top-0 md:h-screen shrink-0 border-r border-[var(--border)] bg-[var(--surface)] flex-col justify-between transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-16' : 'w-56'
        }`}
      >
        <div>
          <div
            className={`h-14 flex items-center border-b border-[var(--border)] ${
              sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
            }`}
          >
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 bg-[var(--accent)] inline-block shrink-0" />
                <span className="font-mono-num text-sm font-bold tracking-[0.2em]">
                  MONO
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="p-2.5 space-y-0.5" aria-label="Primary">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(id)}
                  title={sidebarCollapsed ? label : undefined}
                  aria-label={label}
                  className={`w-full flex items-center transition-colors cursor-pointer ${
                    sidebarCollapsed
                      ? 'justify-center px-2 py-2.5'
                      : 'justify-between px-3 py-2 text-sm'
                  } ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span>{label}</span>}
                  </span>
                  {!sidebarCollapsed && id === 'todos' && openTodoCount > 0 && (
                    <span className="font-mono-num text-[10px] opacity-80">
                      {openTodoCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-2.5 border-t border-[var(--border)] space-y-1.5">
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            title={sidebarCollapsed ? 'MONO AI' : undefined}
            aria-label="MONO AI"
            className={`w-full inline-flex items-center border font-medium transition-colors cursor-pointer ${
              sidebarCollapsed ? 'justify-center p-2' : 'gap-2 px-3 py-2 text-xs'
            } ${
              chatOpen
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                : 'border-[var(--border-strong)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]'
            }`}
          >
            <GeminiStarIcon className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>MONO AI</span>}
          </button>

          <button
            type="button"
            onClick={() => navigate('settings')}
            title={sidebarCollapsed ? 'Settings & Backup' : undefined}
            aria-label="Settings & Backup"
            className={`w-full flex items-center text-xs transition-colors cursor-pointer ${
              sidebarCollapsed ? 'justify-center p-2' : 'gap-2 px-3 py-2'
            } ${
              section === 'settings'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Settings &amp; Backup</span>}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Sign Out' : undefined}
            aria-label="Sign Out"
            className={`w-full flex items-center text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer ${
              sidebarCollapsed ? 'justify-center p-2' : 'gap-2 px-3 py-2'
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile-Only Header */}
        <header className="md:hidden h-14 border-b border-[var(--border)] px-4 flex items-center justify-between gap-3 bg-[var(--bg)] sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation"
              className="p-1.5 border border-[var(--border)] cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <span className="font-mono-num text-sm font-bold tracking-[0.2em]">
              MONO
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                chatOpen
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                  : 'border-[var(--border-strong)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]'
              }`}
            >
              <GeminiStarIcon className="w-3.5 h-3.5" />
              <span>MONO AI</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              aria-label="Workspace settings"
              className={`p-2 border cursor-pointer ${
                section === 'settings'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                  : 'border-[var(--border)]'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <nav className="md:hidden border-b border-[var(--border)] bg-[var(--surface)] p-3 grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`flex items-center gap-2 px-3 py-2 text-xs border cursor-pointer ${
                  section === id
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-medium'
                    : 'border-[var(--border)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </nav>
        )}

        {/* Active Page */}
        <main className="flex-1 p-4 md:p-7 max-w-[1440px] w-full mx-auto">
          {error ? (
            <div className="border border-[var(--border-strong)] p-6 space-y-3 max-w-md mx-auto mt-12">
              <div className="font-mono-num text-xs uppercase font-semibold">
                Connection Error
              </div>
              <p className="text-xs text-[var(--fg-muted)]">{error}</p>
              <button
                type="button"
                onClick={refreshAll}
                className="bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : loading ? (
            <div className="py-20 text-center font-mono-num text-xs text-[var(--fg-muted)] uppercase tracking-widest">
              Loading MONO...
            </div>
          ) : (
            <div key={section} className="page-enter">
              <PageErrorBoundary resetKey={section}>
                {section === 'today' && (
                  <TodayView
                    calendars={calendars}
                    events={events}
                    todos={todos}
                    goals={goals}
                    habits={habits.filter((h) => !h.archived)}
                    habitLogs={habitLogs}
                    dailyLogs={dailyLogs}
                    scratchpad={scratchpad}
                    onScratchpadChange={setScratchpad}
                    onNavigate={navigate}
                    onRefresh={refreshAll}
                  />
                )}
                {section === 'calendar' && (
                  <CalendarView
                    calendars={calendars}
                    events={events}
                    onRefresh={refreshAll}
                  />
                )}
                {section === 'todos' && (
                  <TodosView todos={todos} onRefresh={refreshAll} />
                )}
                {section === 'goals' && (
                  <GoalsView goals={goals} onRefresh={refreshAll} />
                )}
                {section === 'tracker' && (
                  <TrackerView
                    habits={habits}
                    habitLogs={habitLogs}
                    dailyLogs={dailyLogs}
                    onRefresh={refreshAll}
                  />
                )}
                {section === 'focus' && (
                  <FocusForestView
                    sessions={focusSessions}
                    onRefresh={refreshAll}
                  />
                )}
                {section === 'notes' && (
                  <NotesView
                    folders={noteFolders}
                    notes={notes}
                    selectedNoteId={selectedNoteId}
                    onSelectNote={setSelectedNoteId}
                    onRefresh={refreshAll}
                  />
                )}
                {section === 'settings' && (
                  <SettingsView user={authStatus?.user ?? null} />
                )}
              </PageErrorBoundary>
            </div>
          )}
        </main>
      </div>

      {/* AI Chat Drawer */}
      <AiChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        onOpenSettings={() => {
          setChatOpen(false);
          navigate('settings');
        }}
        onWorkspaceMutated={refreshAll}
      />
    </div>
  );
}
