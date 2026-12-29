import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  FileText,
  Flame,
  LayoutDashboard,
  Plus,
  Search,
  Target,
} from 'lucide-react';
import type { NavSection, Note, Todo } from '../types';
import { ModalDialog } from './ModalDialog';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  notes: Note[];
  todos: Todo[];
  onNavigate: (section: NavSection) => void;
  onOpenNote: (noteId: number) => void;
  onQuickCreateTodo: (title: string) => Promise<void>;
  onQuickCreateNote: (title: string) => Promise<void>;
}

const VIEWS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'today', label: 'Today Overview', icon: LayoutDashboard },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'todos', label: 'ToDos', icon: CheckSquare },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'tracker', label: 'Daily Tracker', icon: Flame },
  { id: 'notes', label: 'Notes Vault', icon: FileText },
];

export function CommandPalette({
  open,
  onClose,
  notes,
  todos,
  onNavigate,
  onOpenNote,
  onQuickCreateTodo,
  onQuickCreateNote,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const matchingViews = useMemo(
    () => VIEWS.filter((v) => !q || v.label.toLowerCase().includes(q)),
    [q]
  );

  const matchingNotes = useMemo(
    () =>
      notes
        .filter(
          (n) =>
            !q ||
            n.title.toLowerCase().includes(q) ||
            n.tags.toLowerCase().includes(q) ||
            n.folder.toLowerCase().includes(q)
        )
        .slice(0, 5),
    [notes, q]
  );

  const matchingTodos = useMemo(
    () =>
      todos
        .filter((t) => !t.completed && (!q || t.title.toLowerCase().includes(q)))
        .slice(0, 4),
    [todos, q]
  );

  const closeAndReset = () => {
    setQuery('');
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={closeAndReset} title="Command Palette">
      <div className="space-y-4">
        <div className="flex items-center gap-2 border border-[var(--border-strong)] px-3 py-2 bg-[var(--surface)]">
          <Search className="w-4 h-4 text-[var(--fg-muted)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, search notes, or type to quick-create..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--fg-muted)]"
          />
        </div>

        {query.trim().length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                await onQuickCreateTodo(query.trim());
                closeAndReset();
              }}
              className="flex items-center gap-2 border border-[var(--border)] px-3 py-2 text-xs hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors cursor-pointer text-left"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">New ToDo: “{query.trim()}”</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onQuickCreateNote(query.trim());
                closeAndReset();
              }}
              className="flex items-center gap-2 border border-[var(--border)] px-3 py-2 text-xs hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors cursor-pointer text-left"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">New Note: “{query.trim()}”</span>
            </button>
          </div>
        )}

        <div className="max-h-72 overflow-y-auto space-y-4 pr-1">
          {matchingViews.length > 0 && (
            <div>
              <div className="font-mono-num text-[10px] uppercase tracking-widest text-[var(--fg-muted)] mb-1.5">
                Views
              </div>
              <div className="space-y-0.5">
                {matchingViews.map((v) => {
                  const Icon = v.icon;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        onNavigate(v.id);
                        closeAndReset();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm hover:bg-[var(--surface-hover)] text-left cursor-pointer transition-colors"
                    >
                      <Icon className="w-4 h-4 text-[var(--fg-muted)]" />
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchingNotes.length > 0 && (
            <div>
              <div className="font-mono-num text-[10px] uppercase tracking-widest text-[var(--fg-muted)] mb-1.5">
                Notes
              </div>
              <div className="space-y-0.5">
                {matchingNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      onOpenNote(n.id);
                      closeAndReset();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 text-sm hover:bg-[var(--surface-hover)] text-left cursor-pointer transition-colors"
                  >
                    <span className="truncate">{n.title}</span>
                    <span className="font-mono-num text-[10px] text-[var(--fg-muted)] shrink-0 ml-2">
                      {n.folder}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingTodos.length > 0 && (
            <div>
              <div className="font-mono-num text-[10px] uppercase tracking-widest text-[var(--fg-muted)] mb-1.5">
                Open ToDos
              </div>
              <div className="space-y-0.5">
                {matchingTodos.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onNavigate('todos');
                      closeAndReset();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 text-sm hover:bg-[var(--surface-hover)] text-left cursor-pointer transition-colors"
                  >
                    <span className="truncate">{t.title}</span>
                    <span className="font-mono-num text-[10px] uppercase border border-[var(--border)] px-1.5 py-0.5 ml-2">
                      {t.priority}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
