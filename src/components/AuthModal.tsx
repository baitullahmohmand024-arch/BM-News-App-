import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { AuthState } from '../shared/types';

interface AuthModalProps {
  open: boolean;
  authState: AuthState;
  onClose: () => void;
  onAuthenticated: (user: NonNullable<AuthState['user']>) => void;
}

export function AuthModal({ open, authState, onClose, onAuthenticated }: AuthModalProps) {
  const isFirstRun = authState.needsFirstRunSetup;
  const [name, setName] = useState('Chief Editor');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isFirstRun) {
        const res = await api.setupAdmin({ name: name.trim(), email: email.trim(), password });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await api.login({
          email: email.trim() || undefined,
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md border border-[#E2DFD7] bg-white p-6 text-[#0F172A] dark:border-white/10 dark:bg-[#111B2E] dark:text-[#F1F5F9]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2DFD7] pb-4 dark:border-white/10">
          <div>
            <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
              BM NEWS · Newsroom Security
            </p>
            <h2 id="auth-modal-title" className="mt-1 font-serif text-2xl font-semibold">
              {isFirstRun ? 'Claim Admin Account' : 'Editor Sign In'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            aria-label="Close sign in dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {isFirstRun
            ? 'No admin account has been configured yet. Create your newsroom administrator credentials to save drafts, upload brand references, connect Facebook Pages, and adjust publishing rules.'
            : authState.adminPasscodeEnvActive
              ? 'Sign in with your editor account or the configured server admin passcode.'
              : 'Sign in to access private drafts, uploaded graphic references, Meta publishing, and system settings.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isFirstRun && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                placeholder="Chief Editor"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Email address {!isFirstRun && authState.adminPasscodeEnvActive ? '(optional with passcode)' : ''}
            </label>
            <input
              type="email"
              required={isFirstRun || !authState.adminPasscodeEnvActive}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
              placeholder="editor@bmnews.org"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {isFirstRun ? 'Choose password (8+ characters)' : 'Password / Passcode'}
            </label>
            <input
              type="password"
              required
              minLength={isFirstRun ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#162238] disabled:opacity-50 dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
            >
              <Lock className="h-4 w-4" />
              {loading ? 'Verifying…' : isFirstRun ? 'Create Admin' : 'Sign In'}
            </button>
          </div>
        </form>

        <p className="mt-4 border-t border-[#E2DFD7] pt-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          Sessions are kept strictly in memory with salted password hashing on the server.
        </p>
      </div>
    </div>
  );
}
