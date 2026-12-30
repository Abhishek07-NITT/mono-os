import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
  Eye,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  Pencil,
  PenLine,
  Pin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { api } from '../api';
import type { Note, NoteFolder } from '../types';
import { formatDDMMYYYY } from '../utils/dates';

interface NotesViewProps {
  folders: NoteFolder[];
  notes: Note[];
  selectedNoteId: number | null;
  onSelectNote: (id: number | null) => void;
  onRefresh: () => Promise<void>;
}

type EditorMode = 'preview' | 'write' | 'split';

function extractErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Operation failed';
  try {
    const parsed = JSON.parse(raw);
    if (parsed.detail) return parsed.detail;
  } catch {
    // plain text
  }
  return raw;
}

export function NotesView({
  folders,
  notes,
  selectedNoteId,
  onSelectNote,
  onRefresh,
}: NotesViewProps) {
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<EditorMode>('preview');
  // Track expanded folders (starts empty so all top-level folders are collapsed on entry)
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create / Rename folder inline state
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<number | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');

  // Inline rename note in sidebar
  const [renamingNoteId, setRenamingNoteId] = useState<number | null>(null);
  const [renameNoteDraft, setRenameNoteDraft] = useState('');

  const activeNote = useMemo(
    () => (selectedNoteId != null ? notes.find((n) => n.id === selectedNoteId) ?? null : null),
    [notes, selectedNoteId]
  );

  const [title, setTitle] = useState(activeNote?.title ?? '');
  const [content, setContent] = useState(activeNote?.content ?? '');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setTitle(activeNote?.title ?? '');
    setContent(activeNote?.content ?? '');
    setSaveState('saved');
    setErrorMsg(null);
  }, [activeNote?.id, activeNote?.title]);

  const showError = (msg: string) => {
    setErrorMsg(msg);
    window.setTimeout(() => setErrorMsg(null), 4000);
  };

  const toggleFolderOpen = (name: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const q = search.trim().toLowerCase();

  const visibleFoldersWithNotes = useMemo(() => {
    const safeFolders = Array.isArray(folders) ? folders : [];
    const safeNotes = Array.isArray(notes) ? notes : [];
    const grouped = new Map<string, Note[]>();
    for (const f of safeFolders) grouped.set(f.name, []);
    for (const n of safeNotes) {
      const nFolder = n.folder || 'Inbox';
      const key = grouped.has(nFolder) ? nFolder : safeFolders[0]?.name ?? nFolder;
      const list = grouped.get(key) ?? [];
      list.push(n);
      grouped.set(key, list);
    }

    if (!q) {
      return safeFolders.map((f) => ({ folder: f, notes: grouped.get(f.name) ?? [] }));
    }

    return safeFolders
      .map((f) => {
        const allInFolder = grouped.get(f.name) ?? [];
        const folderMatches = (f.name || '').toLowerCase().includes(q);
        const matchingNotes = allInFolder.filter((n) =>
          (n.title || '').toLowerCase().includes(q)
        );
        if (!folderMatches && matchingNotes.length === 0) return null;
        return {
          folder: f,
          notes: folderMatches && matchingNotes.length === 0 ? allInFolder : matchingNotes,
        };
      })
      .filter((x): x is { folder: NoteFolder; notes: Note[] } => x !== null);
  }, [folders, notes, q]);

  const scheduleSave = (
    noteId: number,
    patch: { title: string; content: string }
  ) => {
    setSaveState('saving');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(async () => {
      try {
        await api.updateNote(noteId, {
          title: patch.title.trim() || 'Untitled Note',
          content: patch.content,
        });
        await onRefresh();
        setSaveState('saved');
      } catch (err) {
        showError(extractErrorMessage(err));
        setSaveState('saved');
      }
    }, 450);
  };

  const handleFieldChange = (field: 'title' | 'content', val: string) => {
    if (!activeNote) return;
    const next = {
      title: field === 'title' ? val : title,
      content: field === 'content' ? val : content,
    };
    if (field === 'title') setTitle(val);
    if (field === 'content') setContent(val);
    scheduleSave(activeNote.id, next);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    try {
      await api.createNoteFolder(clean);
      setNewFolderName('');
      setCreatingFolder(false);
      await onRefresh();
    } catch (err) {
      showError(extractErrorMessage(err));
    }
  };

  const handleRenameFolder = async (folderObj: NoteFolder) => {
    const clean = renameFolderDraft.trim();
    if (!clean || clean === folderObj.name) {
      setRenamingFolderId(null);
      return;
    }
    try {
      await api.renameNoteFolder(folderObj.id, clean);
      setRenamingFolderId(null);
      await onRefresh();
    } catch (err) {
      showError(extractErrorMessage(err));
    }
  };

  const handleDeleteFolder = async (folderObj: NoteFolder) => {
    try {
      await api.deleteNoteFolder(folderObj.id);
      if (activeNote && activeNote.folder === folderObj.name) {
        const nextNote = notes.find((n) => n.folder !== folderObj.name);
        onSelectNote(nextNote?.id ?? null);
      }
      await onRefresh();
    } catch (err) {
      showError(extractErrorMessage(err));
    }
  };

  const handleCreateNote = async (targetFolder?: string, initialTitle = 'Untitled Note') => {
    const folderName = targetFolder || activeNote?.folder || folders[0]?.name || 'Inbox';
    try {
      const created = await api.createNote({
        title: initialTitle,
        content: '',
        folder: folderName,
      });
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        next.add(folderName);
        return next;
      });
      await onRefresh();
      onSelectNote(created.id);
      setMode('write');
    } catch (err) {
      showError(extractErrorMessage(err));
    }
  };

  const handleRenameNoteInline = async (note: Note) => {
    const clean = renameNoteDraft.trim();
    if (!clean || clean === note.title) {
      setRenamingNoteId(null);
      return;
    }
    try {
      await api.updateNote(note.id, { title: clean });
      setRenamingNoteId(null);
      await onRefresh();
    } catch (err) {
      showError(extractErrorMessage(err));
    }
  };

  const handleTogglePin = async () => {
    if (!activeNote) return;
    await api.updateNote(activeNote.id, { pinned: !activeNote.pinned });
    await onRefresh();
  };

  const handleDeleteNote = async (noteId: number) => {
    await api.deleteNote(noteId);
    if (activeNote?.id === noteId) {
      onSelectNote(null);
    }
    await onRefresh();
  };

  // Render Markdown cleanly (strip redundant leading H1 if it duplicates the note title)
  const renderedHtml = useMemo(() => {
    let md = content;
    const trimmedTitle = title.trim();
    if (trimmedTitle) {
      const escaped = trimmedTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      md = md.replace(new RegExp(`^#\\s+${escaped}\\s*(?:\\r?\\n)+`, 'i'), '');
    }
    const withWikiLinks = md.replace(/\[\[([^\]]+)\]\]/g, (_, linkText: string) => {
      const clean = linkText.trim();
      return `<a class="wikilink" data-wikilink="${clean.replace(/"/g, '&quot;')}">${clean}</a>`;
    });
    const raw = marked.parse(withWikiLinks, { async: false }) as string;
    return DOMPurify.sanitize(raw, {
      ADD_ATTR: ['data-wikilink', 'class'],
    });
  }, [content, title]);

  const handlePreviewClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-wikilink]');
    if (!target) return;
    e.preventDefault();
    const linkTitle = target.getAttribute('data-wikilink');
    if (!linkTitle) return;
    const existing = notes.find(
      (n) => n.title.toLowerCase() === linkTitle.toLowerCase()
    );
    if (existing) {
      onSelectNote(existing.id);
    } else {
      await handleCreateNote(activeNote?.folder, linkTitle);
    }
  };

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <div className="h-[calc(100vh-4rem)] min-h-[540px] border border-[var(--border)] grid grid-cols-1 md:grid-cols-12 bg-[var(--bg)]">
      {/* Left Explorer Sidebar: Folders & Files Tree */}
      <aside className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-[var(--border)] flex flex-col min-h-0">
        <div className="p-3 border-b border-[var(--border)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-num text-[11px] uppercase tracking-widest font-semibold">
              Notes Vault
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setCreatingFolder((v) => !v);
                  setNewFolderName('');
                }}
                title="New folder"
                aria-label="New folder"
                className="p-1.5 border border-[var(--border)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleCreateNote()}
                title="New note"
                aria-label="New note"
                className="p-1.5 bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
              >
                <FilePlus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {creatingFolder && (
            <form onSubmit={handleCreateFolder} className="flex gap-1">
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name..."
                className="flex-1 border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1 text-xs outline-none"
              />
              <button
                type="submit"
                aria-label="Create folder"
                className="bg-[var(--accent)] text-[var(--accent-fg)] px-2 py-1 text-xs cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCreatingFolder(false)}
                aria-label="Cancel"
                className="border border-[var(--border)] px-1.5 py-1 text-xs cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          <div className="flex items-center gap-2 border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
            <Search className="w-3.5 h-3.5 text-[var(--fg-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--fg-muted)]"
            />
          </div>

          {errorMsg && (
            <div className="border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Collapsible Folder -> Files Tree */}
        <div className="flex-1 overflow-y-auto py-2 px-1.5 space-y-1">
          {visibleFoldersWithNotes.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--fg-muted)]">
              {q ? 'No matching folders or files.' : 'Create a folder to organize notes.'}
            </div>
          ) : (
            visibleFoldersWithNotes.map(({ folder: folderObj, notes: folderNotes }) => {
              const isCollapsed = !expandedFolders.has(folderObj.name) && !q;
              const isRenaming = renamingFolderId === folderObj.id;

              return (
                <div key={folderObj.id} className="space-y-0.5">
                  {/* Folder Row */}
                  <div className="group flex items-center justify-between gap-1 px-2 py-1.5 hover:bg-[var(--surface)]">
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleRenameFolder(folderObj);
                        }}
                        className="flex items-center gap-1 flex-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameFolderDraft}
                          onChange={(e) => setRenameFolderDraft(e.target.value)}
                          onBlur={() => handleRenameFolder(folderObj)}
                          className="flex-1 border border-[var(--border-strong)] bg-[var(--bg)] px-1.5 py-0.5 text-xs outline-none"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleFolderOpen(folderObj.name)}
                        className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--fg-muted)] shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--fg-muted)] shrink-0" />
                        )}
                        <Folder className="w-3.5 h-3.5 text-[var(--fg-muted)] shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          {folderObj.name}
                        </span>
                        <span className="font-mono-num text-[10px] text-[var(--fg-subtle)] ml-1">
                          {folderNotes.length}
                        </span>
                      </button>
                    )}

                    {!isRenaming && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCreateNote(folderObj.name)}
                          title={`New note in ${folderObj.name}`}
                          aria-label={`New note in ${folderObj.name}`}
                          className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                        >
                          <FilePlus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolderId(folderObj.id);
                            setRenameFolderDraft(folderObj.name);
                          }}
                          title="Rename folder"
                          aria-label={`Rename ${folderObj.name}`}
                          className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFolder(folderObj)}
                          title="Delete folder and its notes"
                          aria-label={`Delete ${folderObj.name}`}
                          className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Notes inside Folder */}
                  {!isCollapsed && (
                    <div className="pl-5 space-y-0.5">
                      {folderNotes.map((n) => {
                        const selected = activeNote?.id === n.id;
                        const isRenamingFile = renamingNoteId === n.id;
                        return (
                          <div
                            key={n.id}
                            className={`group flex items-center justify-between gap-1 px-2 py-1.5 transition-colors ${
                              selected
                                ? 'bg-[var(--surface-hover)] border-l-2 border-l-[var(--accent)]'
                                : 'hover:bg-[var(--surface)]'
                            }`}
                          >
                            {isRenamingFile ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  handleRenameNoteInline(n);
                                }}
                                className="flex-1"
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  value={renameNoteDraft}
                                  onChange={(e) => setRenameNoteDraft(e.target.value)}
                                  onBlur={() => handleRenameNoteInline(n)}
                                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-1.5 py-0.5 text-xs outline-none"
                                />
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelectNote(n.id)}
                                className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5 text-[var(--fg-muted)] shrink-0" />
                                <span className="text-xs truncate">{n.title}</span>
                                {n.pinned && (
                                  <Pin className="w-2.5 h-2.5 text-[var(--fg-muted)] shrink-0" />
                                )}
                              </button>
                            )}

                            {!isRenamingFile && (
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingNoteId(n.id);
                                    setRenameNoteDraft(n.title);
                                  }}
                                  title="Rename note"
                                  aria-label={`Rename ${n.title}`}
                                  className="p-0.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNote(n.id)}
                                  title="Delete note"
                                  aria-label={`Delete ${n.title}`}
                                  className="p-0.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Obsidian-Style Editor + Preview */}
      <div className="md:col-span-8 lg:col-span-9 flex flex-col min-h-0">
        {!activeNote ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[var(--fg-muted)]">
            <FileText className="w-8 h-8 opacity-40" />
            <p className="text-sm">Select a note or create a new one.</p>
            <button
              type="button"
              onClick={() => handleCreateNote()}
              className="bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs cursor-pointer"
            >
              Create Note
            </button>
          </div>
        ) : (
          <>
            {/* Editor Toolbar */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5 bg-[var(--surface)]">
              <span className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                {saveState === 'saving' ? 'Saving...' : 'Saved'}
              </span>

              <div className="flex items-center gap-2">

                {/* Icon order: Preview -> Edit -> Split */}
                <div className="inline-flex border border-[var(--border)] bg-[var(--bg)]">
                  {(
                    [
                      { id: 'preview', icon: Eye, label: 'Preview' },
                      { id: 'write', icon: PenLine, label: 'Edit' },
                      { id: 'split', icon: Columns2, label: 'Split' },
                    ] as const
                  ).map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMode(id)}
                      title={label}
                      className={`p-1.5 cursor-pointer ${
                        mode === id
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleTogglePin}
                  aria-label="Pin note"
                  title={activeNote.pinned ? 'Unpin' : 'Pin'}
                  className={`p-1.5 border cursor-pointer ${
                    activeNote.pinned
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteNote(activeNote.id)}
                  aria-label="Delete note"
                  title="Delete note"
                  className="p-1.5 border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Title Input */}
            <div className="px-6 pt-5 pb-3 border-b border-[var(--border)]">
              <input
                type="text"
                value={title}
                onChange={(e) => handleFieldChange('title', e.target.value)}
                placeholder="Note title..."
                className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-[var(--fg-subtle)]"
              />
            </div>

            {/* Content Area (Preview / Edit / Split) */}
            <div
              className={`flex-1 min-h-0 grid ${
                mode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {(mode === 'write' || mode === 'split') && (
                <textarea
                  value={content}
                  onChange={(e) => handleFieldChange('content', e.target.value)}
                  placeholder="Write in Markdown..."
                  className={`w-full h-full resize-none bg-transparent p-6 font-mono-num text-[13px] leading-relaxed outline-none ${
                    mode === 'split' ? 'lg:border-r border-[var(--border)]' : ''
                  }`}
                />
              )}

              {(mode === 'preview' || mode === 'split') && (
                <div
                  onClick={handlePreviewClick}
                  className="h-full overflow-y-auto p-6 mono-prose text-sm"
                  dangerouslySetInnerHTML={{ __html: renderedHtml }}
                />
              )}
            </div>

            {/* Minimal Footer (No Backlinks) */}
            <div className="border-t border-[var(--border)] px-5 py-2 bg-[var(--surface)] flex items-center justify-between text-[10px] font-mono-num text-[var(--fg-muted)]">
              <span>Updated {formatDDMMYYYY(activeNote.updated_at)}</span>
              <span>
                {wordCount} words · {content.length} chars
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
