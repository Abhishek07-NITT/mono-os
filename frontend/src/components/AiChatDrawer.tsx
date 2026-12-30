import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  RotateCcw,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { AISettings, ExecutedAction } from '../types';
import { GeminiStarIcon } from './GeminiStarIcon';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  actions?: ExecutedAction[];
  apiCalls?: number;
  totalTokens?: number | null;
}

interface AiChatDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onWorkspaceMutated: () => Promise<void>;
}

const CHAT_STORAGE_KEY = 'mono-ai-chat-messages';
const INTERACTION_STORAGE_KEY = 'mono-ai-interaction-id';

function loadStoredMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredInteractionId(): string | null {
  try {
    return localStorage.getItem(INTERACTION_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function AiChatDrawer({
  open,
  onClose,
  onOpenSettings,
  onWorkspaceMutated,
}: AiChatDrawerProps) {
  const [aiSettings, setAiSettings] = useState<AISettings | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(loadStoredMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [interactionId, setInteractionId] = useState<string | null>(
    loadStoredInteractionId
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-50)));
    } catch {
      // ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      if (interactionId) localStorage.setItem(INTERACTION_STORAGE_KEY, interactionId);
      else localStorage.removeItem(INTERACTION_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, [interactionId]);

  useEffect(() => {
    if (open) {
      api
        .getAISettings()
        .then(setAiSettings)
        .catch(() => {});
    }
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const historyPayload = messages
      .filter((m): m is ChatMessage & { role: 'user' | 'assistant' } => m.role !== 'error')
      .slice(-16)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await api.sendChat(trimmed, interactionId, historyPayload);
      setInteractionId(res.interaction_id);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          actions: res.actions,
          apiCalls: res.api_calls,
          totalTokens: res.total_tokens,
        },
      ]);
      if (res.actions.length > 0) {
        await onWorkspaceMutated();
      }
    } catch (err) {
      let detail = err instanceof Error ? err.message : 'Request failed';
      try {
        const parsed = JSON.parse(detail);
        if (parsed.detail) detail = parsed.detail;
      } catch {
        // plain string
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: detail,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <aside
      aria-label="MONO AI Assistant"
      className="fixed top-0 right-0 z-40 h-screen w-full sm:w-[420px] border-l border-[var(--border-strong)] bg-[var(--bg)] flex flex-col shadow-2xl"
    >
      {/* Header */}
      <div className="h-14 border-b border-[var(--border)] px-4 flex items-center justify-between bg-[var(--surface)] shrink-0">
        <div className="flex items-center gap-2">
          <GeminiStarIcon className="w-4 h-4" />
          <div className="text-xs font-semibold uppercase tracking-wider">
            MONO AI
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setInteractionId(null);
              try {
                localStorage.removeItem(CHAT_STORAGE_KEY);
                localStorage.removeItem(INTERACTION_STORAGE_KEY);
              } catch {
                // ignore
              }
            }}
            title="Clear chat"
            aria-label="Clear chat"
            className="p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI chat"
            className="p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Missing API Key Banner */}
      {aiSettings && !aiSettings.has_api_key && (
        <div className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-xs text-[var(--fg-muted)]">
            Add your free Gemini API key to enable automatic actions.
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 bg-[var(--accent)] text-[var(--accent-fg)] px-2.5 py-1 text-[11px] font-medium shrink-0 cursor-pointer"
          >
            <KeyRound className="w-3 h-3" /> Setup Key
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="space-y-1 pt-4">
            <div className="text-sm font-medium">
              Tell MONO what to do.
            </div>
            <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
              I can create, update, or delete calendars, events, ToDos, goals, habits, daily check-ins, Obsidian notes, and your scratchpad — all from one prompt.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`space-y-2 ${
                m.role === 'user' ? 'flex flex-col items-end' : ''
              }`}
            >
              <div
                className={`px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap max-w-[92%] ${
                  m.role === 'user'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : m.role === 'error'
                      ? 'border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)]'
                      : 'border border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                {m.text}
              </div>

              {m.actions && m.actions.length > 0 && (
                <div className="space-y-1 w-full">
                  {m.actions.map((act, idx) => (
                    <div
                      key={`${m.id}-act-${idx}`}
                      className="flex items-center gap-1.5 font-mono-num text-[10px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--fg-muted)]"
                    >
                      {act.ok ? (
                        <CheckCircle2 className="w-3 h-3 text-[var(--fg)] shrink-0" />
                      ) : (
                        <XCircle className="w-3 h-3 shrink-0" />
                      )}
                      <span className="truncate">{act.summary}</span>
                    </div>
                  ))}
                </div>
              )}

              {m.role === 'assistant' && m.apiCalls != null && (
                <div className="font-mono-num text-[10px] text-[var(--fg-subtle)]">
                  {m.apiCalls} {m.apiCalls === 1 ? 'API call' : 'API calls'}
                  {m.totalTokens ? ` · ${m.totalTokens} tokens` : ''}
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="font-mono-num text-[11px] text-[var(--fg-muted)] animate-pulse">
            Executing...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Prompt Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="border-t border-[var(--border)] p-3 bg-[var(--surface)] shrink-0"
      >
        <div className="flex items-end gap-2 border border-[var(--border-strong)] bg-[var(--bg)] p-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendPrompt(input);
              }
            }}
            placeholder="e.g. Add P1 todo 'Submit report' due 31/12/2026..."
            className="flex-1 bg-transparent text-xs outline-none resize-none placeholder:text-[var(--fg-muted)]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send prompt"
            className="bg-[var(--accent)] text-[var(--accent-fg)] p-2 cursor-pointer disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="font-mono-num text-[10px] text-[var(--fg-muted)] mt-1.5 flex justify-between">
          <span>Shift+Enter newline</span>
          <span>Enter to send</span>
        </div>
      </form>
    </aside>
  );
}
