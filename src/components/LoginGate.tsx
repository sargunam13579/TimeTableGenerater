import React from 'react';
import { Building2, CalendarDays, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { GoogleAccountPanel } from './GoogleAuthModal';

interface LoginGateProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  googleClientId: string;
  onGoogleClientIdChange: (value: string) => void;
  onGoogleSignIn: (prompt?: '' | 'consent' | 'select_account') => Promise<void>;
  googleSigningIn: boolean;
  googleAuthError: string | null;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  theme,
  onToggleTheme,
  googleClientId,
  onGoogleClientIdChange,
  onGoogleSignIn,
  googleSigningIn,
  googleAuthError,
}) => {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top-right theme toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="absolute top-5 right-5 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-xs transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50 sm:p-9 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-500/30">
            <CalendarDays className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            TimeTableGenerater
          </h1>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
            College Timetable Generator
          </p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Sign in with your Google account to configure college timings, manage
            departments/faculty/subjects, and generate clash-free timetables.
          </p>
        </div>

        {/* Google Auth Panel (hides Client ID box when VITE_GOOGLE_CLIENT_ID is set) */}
        <div className="mt-6">
          <GoogleAccountPanel
            googleAuth={null}
            googleClientId={googleClientId}
            onGoogleClientIdChange={onGoogleClientIdChange}
            onGoogleSignIn={onGoogleSignIn}
            onGoogleSignOut={async () => {}}
            googleSigningIn={googleSigningIn}
            googleAuthError={googleAuthError}
          />
        </div>

        {/* Feature Highlights */}
        <div className="mt-6 grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-3 dark:border-slate-800 dark:bg-slate-800/40">
            <ShieldCheck className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <div className="mt-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              Zero Clashes
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-3 dark:border-slate-800 dark:bg-slate-800/40">
            <Building2 className="mx-auto h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <div className="mt-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              All Colleges Supported
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-3 dark:border-slate-800 dark:bg-slate-800/40">
            <Mail className="mx-auto h-4 w-4 text-amber-600 dark:text-amber-400" />
            <div className="mt-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              Faculty Email Delivery
            </div>
          </div>
        </div>

        {/* Footer Links */}
        <div className="mt-6 flex items-center justify-center gap-4 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <a href="/privacy" className="hover:text-indigo-600 hover:underline dark:hover:text-indigo-400">
            Privacy Policy
          </a>
          <span>•</span>
          <a href="/terms" className="hover:text-indigo-600 hover:underline dark:hover:text-indigo-400">
            Terms of Service
          </a>
        </div>
      </div>
    </div>
  );
};
