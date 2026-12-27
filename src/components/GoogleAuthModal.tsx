import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  getEnvGoogleClientId,
  GoogleAuthSession,
  isGoogleSessionValid,
  isValidGoogleClientId,
} from '../utils/gmailApi';

export const GoogleLogoIcon: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4',
}) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
    />
    <path
      fill="#34A853"
      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09Z"
    />
    <path
      fill="#EA4335"
      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
    />
  </svg>
);

interface GoogleAccountPanelProps {
  googleAuth: GoogleAuthSession | null;
  googleClientId: string;
  onGoogleClientIdChange: (value: string) => void;
  onGoogleSignIn: (prompt?: '' | 'consent' | 'select_account') => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  googleSigningIn: boolean;
  googleAuthError: string | null;
}

export const GoogleAccountPanel: React.FC<GoogleAccountPanelProps> = ({
  googleAuth,
  googleClientId,
  onGoogleClientIdChange,
  onGoogleSignIn,
  onGoogleSignOut,
  googleSigningIn,
  googleAuthError,
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const envClientId = getEnvGoogleClientId();
  const isEnvConfigured = Boolean(envClientId);
  const validClientId = isValidGoogleClientId(googleClientId);
  const connected = isGoogleSessionValid(googleAuth);

  if (connected && googleAuth) {
    return (
      <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/70 dark:bg-emerald-950/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {googleAuth.picture ? (
              <img
                src={googleAuth.picture}
                alt={googleAuth.name}
                referrerPolicy="no-referrer"
                className="h-10 w-10 shrink-0 rounded-full border border-emerald-200 object-cover dark:border-emerald-800"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
                {(googleAuth.name || googleAuth.email).charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Signed in with Google</span>
              </div>
              <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {googleAuth.name}
              </div>
              <div className="truncate text-xs text-slate-600 dark:text-slate-300">
                {googleAuth.email}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={googleSigningIn}
              onClick={() => void onGoogleSignIn('select_account')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {googleSigningIn ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Switch Account
            </button>
            <button
              type="button"
              disabled={googleSigningIn}
              onClick={() => void onGoogleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900/70 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
        <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
          Faculty replies go directly to <strong>{googleAuth.email}</strong>. No App Password
          required — works for every college with a single login.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
      {isEnvConfigured ? (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <p className="max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Sign in with your Google account to send timetables to your faculty. Faculty
            members do <strong>not</strong> need to sign in or create any password.
          </p>
          <button
            type="button"
            disabled={!validClientId || googleSigningIn}
            onClick={() => void onGoogleSignIn('select_account')}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
          >
            {googleSigningIn ? (
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            ) : (
              <GoogleLogoIcon className="h-4 w-4" />
            )}
            {googleSigningIn ? 'Signing in...' : 'Continue with Google'}
          </button>
        </div>
      ) : (
        <>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Google OAuth Client ID (developer setup)
            </label>
            <input
              type="text"
              value={googleClientId}
              onChange={(e) => onGoogleClientIdChange(e.target.value)}
              placeholder="1234567890-abcdef.apps.googleusercontent.com"
              spellCheck={false}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {googleClientId.trim() && !validClientId && (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                Client ID should end with <code>.apps.googleusercontent.com</code>.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {showGuide ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              How to get a free Google Client ID (1-time owner setup)
            </button>

            <button
              type="button"
              disabled={!validClientId || googleSigningIn}
              onClick={() => void onGoogleSignIn('select_account')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
            >
              {googleSigningIn ? (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              ) : (
                <GoogleLogoIcon className="h-4 w-4" />
              )}
              {googleSigningIn ? 'Signing in...' : 'Continue with Google'}
            </button>
          </div>

          {showGuide && (
            <ol className="list-inside list-decimal space-y-1.5 rounded-lg border border-slate-200 bg-white p-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <li>
                Open{' '}
                <a
                  href="https://console.cloud.google.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Google Cloud Console
                  <ExternalLink className="h-3 w-3" />
                </a>{' '}
                and create or select a free project.
              </li>
              <li>
                Configure <strong>OAuth consent screen</strong> (<em>External</em> — basic{' '}
                <code>email</code> &amp; <code>profile</code> only, no restricted scopes).
              </li>
              <li>
                Go to <em>Credentials → Create Credentials → OAuth client ID → Web application</em>.
              </li>
              <li>
                Add Authorized JavaScript origin{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono dark:bg-slate-800">
                  http://localhost:5173
                </code>{' '}
                (Google requires <code>localhost</code>, not IP <code>127.0.0.1</code> — and add your
                deployed <code>https://...</code> URL later).
              </li>
              <li>
                Set <code>VITE_GOOGLE_CLIENT_ID</code> in <code>.env.local</code> / Render to hide
                this setup box for all colleges.
              </li>
            </ol>
          )}
        </>
      )}

      {googleAuthError && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{googleAuthError}</span>
        </div>
      )}
    </div>
  );
};

interface GoogleAuthModalProps extends GoogleAccountPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GoogleAuthModal: React.FC<GoogleAuthModalProps> = ({
  isOpen,
  onClose,
  ...panelProps
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !panelProps.googleSigningIn) onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, panelProps.googleSigningIn, onClose]);

  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-800">
              <GoogleLogoIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Google Account
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Continue with Google to send faculty timetables seamlessly
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={panelProps.googleSigningIn}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <GoogleAccountPanel {...panelProps} />
        </div>

        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/80">
          <button
            type="button"
            disabled={panelProps.googleSigningIn}
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
