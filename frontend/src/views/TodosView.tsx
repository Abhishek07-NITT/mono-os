import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { DateInput } from '../components/DateInput';
import type { Priority, Todo, TodoAnalytics } from '../types';
import { formatDDMMYYYY, todayISO } from '../utils/dates';

interface TodosViewProps {
  todos: Todo[];
  onRefresh: () => Promise<void>;
}

type TodoFilter = 'active' | 'today' | 'p1' | 'completed' | 'all';

export function TodosView({ todos, onRefresh }: TodosViewProps) {
  const today = todayISO();
  const [filter, setFilter] = useState<TodoFilter>('active');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('p2');
  const [dueDate, setDueDate] = useState<string>(today);
  const [tag, setTag] = useState('');
  const [analytics, setAnalytics] = useState<TodoAnalytics | null>(null);

  useEffect(() => {
    api
      .getTodoAnalytics()
      .then(setAnalytics)
      .catch(() => {});
  }, [todos]);

  const filtered = useMemo(() => {
    switch (filter) {
      case 'active':
        return todos.filter((t) => !t.completed);
      case 'today':
        return todos.filter((t) => !t.completed && t.due_date === today);
      case 'p1':
        return todos.filter((t) => !t.completed && t.priority === 'p1');
      case 'completed':
        return todos.filter((t) => t.completed);
      case 'all':
        return todos;
    }
  }, [todos, filter, today]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createTodo({
      title: title.trim(),
      priority,
      due_date: dueDate || null,
      tag: tag.trim(),
    });
    setTitle('');
    setTag('');
    await onRefresh();
  };

  const handleToggle = async (t: Todo) => {
    await api.updateTodo(t.id, { completed: !t.completed });
    await onRefresh();
  };

  const handleCyclePriority = async (t: Todo) => {
    const next: Priority = t.priority === 'p1' ? 'p2' : t.priority === 'p2' ? 'p3' : 'p1';
    await api.updateTodo(t.id, { priority: next });
    await onRefresh();
  };

  const handleDelete = async (id: number) => {
    await api.deleteTodo(id);
    await onRefresh();
  };

  const handleDeleteCompleted = async () => {
    await api.deleteCompletedTodos();
    await onRefresh();
  };

  const openCount = todos.filter((t) => !t.completed).length;
  const doneCount = todos.length - openCount;
  const archivedCount =
    (analytics?.archived_completed ?? 0) + (analytics?.archived_incomplete ?? 0);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">ToDos</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-1">
            Fast task capture. Deleted tasks are archived in SQLite for future analytics.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="font-mono-num text-xs text-[var(--fg-muted)]">
            {openCount} open · {doneCount} done
            {archivedCount > 0 ? ` · ${archivedCount} archived` : ''}
          </div>
          {doneCount > 0 && (
            <button
              type="button"
              onClick={handleDeleteCompleted}
              className="inline-flex items-center gap-1.5 border border-[var(--border-strong)] px-2.5 py-1 text-xs hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Completed ({doneCount})
            </button>
          )}
        </div>
      </div>

      {/* Quick Capture Bar */}
      <form
        onSubmit={handleAdd}
        className="border border-[var(--border-strong)] bg-[var(--surface)] p-3 space-y-2.5"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to be done? Press Enter to add..."
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--fg-muted)]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Task
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]">
          <div className="inline-flex border border-[var(--border)]">
            {(['p1', 'p2', 'p3'] as Priority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`font-mono-num text-[11px] uppercase px-2.5 py-1 cursor-pointer ${
                  priority === p
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <DateInput
            value={dueDate}
            onChange={setDueDate}
            ariaLabel="Due date"
            className="w-36 bg-[var(--bg)]"
          />

          <input
            type="text"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="#tag"
            className="border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs outline-none w-28"
          />
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'active', label: 'Active' },
            { id: 'today', label: 'Due Today' },
            { id: 'p1', label: 'P1 Critical' },
            { id: 'completed', label: 'Completed' },
            { id: 'all', label: 'All' },
          ] as { id: TodoFilter; label: string }[]
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
              filter === f.id
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-medium'
                : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      <div className="border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--bg)]">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--fg-muted)]">
            No tasks match this filter.
          </div>
        ) : (
          filtered.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--surface)] transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => handleToggle(t)}
                  aria-label={t.completed ? 'Mark incomplete' : 'Mark complete'}
                  className={`w-4 h-4 border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    t.completed
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'border-[var(--border-strong)]'
                  }`}
                >
                  {t.completed && <Check className="w-3 h-3" />}
                </button>
                <div className="min-w-0">
                  <div
                    className={`text-sm ${
                      t.completed ? 'line-through text-[var(--fg-muted)]' : ''
                    }`}
                  >
                    {t.title}
                  </div>
                  {(t.due_date || t.tag) && (
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[var(--fg-muted)] font-mono-num">
                      {t.due_date && (
                        <span>
                          {t.due_date === today
                            ? `Today (${formatDDMMYYYY(t.due_date)})`
                            : formatDDMMYYYY(t.due_date)}
                        </span>
                      )}
                      {t.tag && <span>#{t.tag}</span>}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCyclePriority(t)}
                  className={`font-mono-num text-[10px] uppercase px-2 py-0.5 border cursor-pointer ${
                    t.priority === 'p1'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                      : 'border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {t.priority}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(t.id)}
                  aria-label="Delete task"
                  title="Delete (archived for analytics)"
                  className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
