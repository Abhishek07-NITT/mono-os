import { useState } from 'react';
import {
  Check,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { DateInput } from '../components/DateInput';
import { ModalDialog } from '../components/ModalDialog';
import type { Goal, GoalStatus, Milestone } from '../types';
import { formatDDMMYYYY } from '../utils/dates';

interface GoalsViewProps {
  goals: Goal[];
  onRefresh: () => Promise<void>;
}

export function GoalsView({ goals, onRefresh }: GoalsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | GoalStatus>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Personal');
  const [targetDate, setTargetDate] = useState('');
  const [milestoneDraft, setMilestoneDraft] = useState('');
  const [milestones, setMilestones] = useState<Milestone[]>([]);

  // Drag-and-drop state for gliding milestones inside the Edit/Create modal
  const [draggingModalIdx, setDraggingModalIdx] = useState<number | null>(null);
  const [dragOverModalIdx, setDragOverModalIdx] = useState<number | null>(null);

  const filtered = goals.filter((g) =>
    statusFilter === 'all' ? true : g.status === statusFilter
  );

  const calcProgress = (list: Milestone[], fallback: number) => {
    if (list.length === 0) return fallback;
    const done = list.filter((m) => m.done).length;
    return Math.round((done / list.length) * 100);
  };

  const openCreateModal = () => {
    setEditingGoal(null);
    setTitle('');
    setDescription('');
    setCategory('Personal');
    setTargetDate('');
    setMilestones([]);
    setMilestoneDraft('');
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal) => {
    setEditingGoal(goal);
    setTitle(goal.title);
    setDescription(goal.description);
    setCategory(goal.category);
    setTargetDate(goal.target_date ?? '');
    setMilestones(goal.milestones.map((m) => ({ ...m })));
    setMilestoneDraft('');
    setModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (editingGoal) {
      const progress = calcProgress(milestones, editingGoal.progress);
      await api.updateGoal(editingGoal.id, {
        title: title.trim(),
        description: description.trim(),
        category: category.trim() || 'Personal',
        target_date: targetDate || null,
        milestones,
        progress,
      });
    } else {
      await api.createGoal({
        title: title.trim(),
        description: description.trim(),
        category: category.trim() || 'Personal',
        target_date: targetDate || null,
        status: 'active',
        progress: calcProgress(milestones, 0),
        milestones,
      });
    }
    setModalOpen(false);
    setEditingGoal(null);
    await onRefresh();
  };

  const handleToggleMilestone = async (goal: Goal, milestoneId: string) => {
    const next = goal.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    const progress = calcProgress(next, goal.progress);
    const status: GoalStatus =
      progress === 100 ? 'completed' : goal.status === 'completed' ? 'active' : goal.status;
    await api.updateGoal(goal.id, { milestones: next, progress, status });
    await onRefresh();
  };

  const handleReorderModalMilestone = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= milestones.length) return;
    setMilestones((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleProgressSlide = async (goal: Goal, progress: number) => {
    await api.updateGoal(goal.id, {
      progress,
      status: progress === 100 ? 'completed' : 'active',
    });
    await onRefresh();
  };

  const handleStatusChange = async (goal: Goal, status: GoalStatus) => {
    await api.updateGoal(goal.id, {
      status,
      progress: status === 'completed' ? 100 : goal.progress,
    });
    await onRefresh();
  };

  const handleDelete = async (id: number) => {
    await api.deleteGoal(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Goals</h1>
          <p className="text-xs text-[var(--fg-muted)] mt-1">
            Break big outcomes into concrete milestones. Edit goals or reorder milestones anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-2 text-xs font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> New Goal
        </button>
      </div>

      {/* Status Filter */}
      <div className="flex gap-1.5">
        {(['active', 'completed', 'paused', 'all'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs capitalize border cursor-pointer ${
              statusFilter === s
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-medium'
                : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Goals Grid */}
      {filtered.length === 0 ? (
        <div className="border border-[var(--border)] py-14 text-center text-xs text-[var(--fg-muted)]">
          No goals in this view. Create one to start tracking.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((goal) => (
            <article
              key={goal.id}
              className="border border-[var(--border)] bg-[var(--bg)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono-num text-[10px] uppercase border border-[var(--border)] px-1.5 py-0.5 text-[var(--fg-muted)]">
                        {goal.category}
                      </span>
                      {goal.target_date && (
                        <span className="font-mono-num text-[10px] text-[var(--fg-muted)]">
                          Target: {formatDDMMYYYY(goal.target_date)}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-semibold tracking-tight">{goal.title}</h2>
                    {goal.description && (
                      <p className="text-xs text-[var(--fg-muted)] mt-1 leading-relaxed">
                        {goal.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <select
                      aria-label="Goal status"
                      value={goal.status}
                      onChange={(e) =>
                        handleStatusChange(goal, e.target.value as GoalStatus)
                      }
                      className="font-mono-num text-[10px] uppercase border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1 outline-none"
                    >
                      <option value="active">Active</option>
                      <option value="completed">Done</option>
                      <option value="paused">Paused</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => openEditModal(goal)}
                      aria-label="Edit goal"
                      title="Edit goal"
                      className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(goal.id)}
                      aria-label="Delete goal"
                      title="Delete goal"
                      className="p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--fg-muted)]">Progress</span>
                    <span className="font-mono-num font-semibold">{goal.progress}%</span>
                  </div>
                  <div className="h-2 w-full bg-[var(--surface-hover)] border border-[var(--border)]">
                    <div
                      className="h-full bg-[var(--accent)] transition-all"
                      style={{ width: `${goal.progress}%` }}
                    />
                  </div>
                  {goal.milestones.length === 0 && (
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={goal.progress}
                      onChange={(e) => handleProgressSlide(goal, Number(e.target.value))}
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  )}
                </div>

                {/* Milestones (clean check-only view; edit/reorder inside Edit modal) */}
                {goal.milestones.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border)] space-y-1.5">
                    <div className="font-mono-num text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                      Milestones ({goal.milestones.filter((m) => m.done).length}/
                      {goal.milestones.length})
                    </div>

                    {goal.milestones.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleToggleMilestone(goal, m.id)}
                        className="w-full flex items-center gap-2.5 py-1 text-left text-xs cursor-pointer min-w-0"
                      >
                        <span
                          className={`w-3.5 h-3.5 border flex items-center justify-center shrink-0 ${
                            m.done
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        >
                          {m.done && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span
                          className={`truncate ${
                            m.done ? 'line-through text-[var(--fg-muted)]' : ''
                          }`}
                        >
                          {m.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit Goal' : 'New Goal'}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1">
              Goal Title
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Run a half marathon"
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1">
              Why / Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context..."
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)] resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider mb-1">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Build, Health, Learning..."
                className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider mb-1">
                Target Date (dd/mm/yyyy)
              </label>
              <DateInput
                value={targetDate}
                onChange={setTargetDate}
                ariaLabel="Target date"
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider mb-1">
              Milestones
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={milestoneDraft}
                onChange={(e) => setMilestoneDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!milestoneDraft.trim()) return;
                    setMilestones((prev) => [
                      ...prev,
                      { id: `m-${Date.now()}`, title: milestoneDraft.trim(), done: false },
                    ]);
                    setMilestoneDraft('');
                  }
                }}
                placeholder="Add a milestone and press Enter..."
                className="flex-1 border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!milestoneDraft.trim()) return;
                  setMilestones((prev) => [
                    ...prev,
                    { id: `m-${Date.now()}`, title: milestoneDraft.trim(), done: false },
                  ]);
                  setMilestoneDraft('');
                }}
                className="border border-[var(--border-strong)] px-3 py-1.5 text-xs cursor-pointer"
              >
                Add
              </button>
            </div>
            {milestones.length > 0 && (
              <ul className="space-y-1 text-xs max-h-44 overflow-y-auto">
                {milestones.map((m, idx) => (
                  <li
                    key={m.id}
                    draggable={milestones.length > 1}
                    onDragStart={(e) => {
                      setDraggingModalIdx(idx);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (draggingModalIdx === null) return;
                      e.preventDefault();
                      setDragOverModalIdx(idx);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggingModalIdx !== null) {
                        handleReorderModalMilestone(draggingModalIdx, idx);
                      }
                      setDraggingModalIdx(null);
                      setDragOverModalIdx(null);
                    }}
                    onDragEnd={() => {
                      setDraggingModalIdx(null);
                      setDragOverModalIdx(null);
                    }}
                    className={`flex items-center justify-between gap-2 border px-2 py-1.5 transition-all ${
                      draggingModalIdx === idx ? 'opacity-40' : ''
                    } ${
                      dragOverModalIdx === idx && draggingModalIdx !== idx
                        ? 'border-[var(--border-strong)] bg-[var(--surface)]'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <span
                      title="Drag to reorder"
                      className="text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                    <input
                      type="text"
                      value={m.title}
                      onChange={(e) =>
                        setMilestones((prev) =>
                          prev.map((x) =>
                            x.id === m.id ? { ...x, title: e.target.value } : x
                          )
                        )
                      }
                      className="flex-1 bg-transparent outline-none text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setMilestones((prev) => prev.filter((x) => x.id !== m.id))
                      }
                      aria-label="Remove milestone"
                      className="px-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer shrink-0"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="border border-[var(--border)] px-3.5 py-1.5 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-1.5 text-xs font-medium cursor-pointer"
            >
              {editingGoal ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
