import { useEffect, useRef, useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { api } from '../api';
import type { AuthStatus } from '../types';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>
          ) => void;
        };
      };
    };
  }
}

interface LoginScreenProps {
  authStatus: AuthStatus;
  onAuthenticated: (next: AuthStatus) => void;
}

export function LoginScreen({ authStatus, onAuthenticated }: LoginScreenProps) {
  const btnContainerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [gisReady, setGisReady] = useState(false);

  const clientId = authStatus.google_client_id;

  useEffect(() => {
    if (!clientId) return;

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (window.google?.accounts?.id) {
      setGisReady(true);
      return;
    }
    if (existing) {
      existing.addEventListener('load', () => setGisReady(true), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => setGisReady(true);
    script.onerror = () =>
      setError('Failed to load Google Sign-In script. Check your internet connection.');
    document.head.appendChild(script);
  }, [clientId]);

  useEffect(() => {
    if (!gisReady || !clientId || !btnContainerRef.current || !window.google?.accounts?.id) {
      return;
    }

    btnContainerRef.current.innerHTML = '';
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        setError(null);
        setVerifying(true);
        try {
          const next = await api.loginWithGoogle(response.credential);
          onAuthenticated(next);
        } catch (err) {
          let msg = err instanceof Error ? err.message : 'Sign-in failed.';
          try {
            const parsed = JSON.parse(msg);
            if (parsed.detail) msg = parsed.detail;
          } catch {
            // plain message
          }
          setError(msg);
        } finally {
          setVerifying(false);
        }
      },
    });

    window.google.accounts.id.renderButton(btnContainerRef.current, {
      theme: 'outline',
      size: 'large',
      type: 'standard',
      shape: 'rectangular',
      text: 'signin_with',
      width: 280,
    });
  }, [gisReady, clientId, onAuthenticated]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--fg)] p-6">
      <div className="w-full max-w-md border border-[var(--border-strong)] bg-[var(--bg)] p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center justify-center gap-2">
            <span className="w-3.5 h-3.5 bg-[var(--accent)] inline-block" />
            <span className="font-mono-num text-base font-bold tracking-[0.25em]">
              MONO
            </span>
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Private workspace. Restricted access only.
          </p>
        </div>

        <div className="border-t border-[var(--border)] pt-6 flex flex-col items-center space-y-4">
          {!clientId ? (
            <div className="w-full border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider">
                <Lock className="w-3.5 h-3.5" /> Configure Google Client ID
              </div>
              <p className="text-[var(--fg-muted)] leading-relaxed">
                Add your Google OAuth 2.0 Web Client ID to{' '}
                <code className="font-mono-num text-[var(--fg)]">backend/.env</code>:
              </p>
              <pre className="border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono-num text-[11px] overflow-x-auto">
                GOOGLE_CLIENT_ID=your-id.apps.googleusercontent.com
              </pre>
              <p className="text-[11px] text-[var(--fg-muted)] leading-relaxed">
                In Google Cloud Console → Credentials → OAuth Client ID (Web application), add{' '}
                <code className="font-mono-num">http://localhost:5173</code> under{' '}
                <strong>Authorized JavaScript origins</strong>, then restart{' '}
                <code className="font-mono-num">./start.sh</code>.
              </p>
            </div>
          ) : (
            <>
              <div
                ref={btnContainerRef}
                className="min-h-[44px] flex items-center justify-center"
              />
              {verifying && (
                <div className="font-mono-num text-[11px] text-[var(--fg-muted)]">
                  Verifying Google account...
                </div>
              )}
            </>
          )}

          {error && (
            <div className="w-full border border-[var(--border-strong)] bg-[var(--surface)] p-3 flex items-start gap-2 text-xs">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
