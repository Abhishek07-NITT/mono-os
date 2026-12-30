import { useEffect, useState } from 'react';
import { Check, Download, KeyRound, Monitor, Moon, Sun, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { AISettings, AuthUser } from '../types';
import { clearWorkspaceCache } from '../utils/cache';

type SchemePreference = 'system' | 'light' | 'dark';

const MODEL_LABELS: Record<string, string> = {
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite (500 RPD · Recommended)',
  'gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite (500 RPD)',
  'gemma-4-31b-it': 'Gemma 4 31B (14.4K RPD)',
  'gemma-4-26b-a4b-it': 'Gemma 4 26B (14.4K RPD)',
  'gemini-helium': 'Gemini Helium (20 RPD)',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen (20 RPD)',
};

function readStoredScheme(): SchemePreference {
  try {
    const val = localStorage.getItem('color-scheme');
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function applyScheme(pref: SchemePreference) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref === 'system' ? 'light dark' : pref;
  }
  try {
    if (pref === 'system') {
      localStorage.removeItem('color-scheme');
    } else {
      localStorage.setItem('color-scheme', pref);
    }
  } catch {
    // ignore storage errors
  }
}

interface SettingsViewProps {
  user: AuthUser | null;
  onRefresh: () => Promise<void>;
}

export function SettingsView({ user, onRefresh }: SettingsViewProps) {
  const [scheme, setScheme] = useState<SchemePreference>(readStoredScheme);
  const [exporting, setExporting] = useState(false);
  const [cacheCleared, setCacheCleared] = useState(false);

  const [aiSettings, setAiSettings] = useState<AISettings | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini-3.5-flash-lite');
  const [aiSaved, setAiSaved] = useState(false);

  useEffect(() => {
    api
      .getAISettings()
      .then((s) => {
        setAiSettings(s);
        setSelectedModel(s.model);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = readStoredScheme();
        setScheme(next);
        const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
        if (meta) meta.content = next === 'system' ? 'light dark' : next;
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleSchemeChange = (next: SchemePreference) => {
    setScheme(next);
    applyScheme(next);
  };

  const handleSaveAI = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: { api_key?: string; model?: string } = { model: selectedModel };
    if (apiKeyInput.trim()) {
      payload.api_key = apiKeyInput.trim();
    }
    const updated = await api.updateAISettings(payload);
    setAiSettings(updated);
    setApiKeyInput('');
    setAiSaved(true);
    window.setTimeout(() => setAiSaved(false), 2000);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await api.exportAll();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const now = new Date();
      const d = String(now.getDate()).padStart(2, '0');
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const y = now.getFullYear();
      a.download = `mono-backup-${d}-${m}-${y}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleClearCache = async () => {
    clearWorkspaceCache();
    setCacheCleared(true);
    await onRefresh();
    window.setTimeout(() => setCacheCleared(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Settings &amp; Backup</h1>
        <p className="text-xs text-[var(--fg-muted)] mt-1">
          Configure AI model, monochrome theme, local cache, and full JSON backups.
          {user ? ` Signed in as ${user.email}.` : ''}
        </p>
      </div>

      {/* AI Assistant Config */}
      <section className="border border-[var(--border)] bg-[var(--bg)] p-5">
        <form onSubmit={handleSaveAI} className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
              <KeyRound className="w-3.5 h-3.5" /> AI Assistant (Gemini)
            </div>
            {aiSettings && (
              <span className="font-mono-num text-[10px] uppercase border border-[var(--border)] px-1.5 py-0.5 text-[var(--fg-muted)]">
                {aiSettings.has_api_key
                  ? `Key active (${aiSettings.key_source})`
                  : 'No key set'}
              </span>
            )}
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[var(--fg-muted)] mb-1">
              Model
            </label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs outline-none focus:border-[var(--border-strong)]"
            >
              {(aiSettings?.available_models ?? Object.keys(MODEL_LABELS)).map((m) => (
                <option key={m} value={m}>
                  {MODEL_LABELS[m] ?? m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[var(--fg-muted)] mb-1">
              Gemini API Key
            </label>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                aiSettings?.has_api_key
                  ? '•••••••••••••••• (leave blank to keep current)'
                  : 'Paste your GEMINI_API_KEY...'
              }
              className="w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-num outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[var(--fg-muted)]">
              Adaptive multi-call mode + Gemini Transcribe 1 voice STT.
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 bg-[var(--accent)] text-[var(--accent-fg)] px-3.5 py-1.5 text-xs font-medium cursor-pointer"
            >
              {aiSaved ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Saved
                </>
              ) : (
                'Save AI Config'
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Appearance */}
      <section className="border border-[var(--border)] bg-[var(--bg)] p-5 space-y-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider mb-1">
            Appearance
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Follow your OS theme or pin Paper (Light) or Ink (Dark).
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'system', label: 'System', icon: Monitor },
              { id: 'light', label: 'Paper', icon: Sun },
              { id: 'dark', label: 'Ink', icon: Moon },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = scheme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSchemeChange(id)}
                className={`flex flex-col items-center gap-1.5 border py-3 px-2 text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                    : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Data Backup & Cache */}
      <section className="border border-[var(--border)] bg-[var(--bg)] p-5 space-y-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider mb-1">
            Data Backup &amp; Cache
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Export a full JSON snapshot of all calendars, events, ToDos, goals, daily tracker logs, Focus Forest trees, and notes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Exporting...' : 'Download JSON Backup'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearCache}
            className="inline-flex items-center gap-2 border border-[var(--border)] px-3.5 py-2 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{cacheCleared ? 'Cache Refreshed' : 'Refresh Local Cache'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
