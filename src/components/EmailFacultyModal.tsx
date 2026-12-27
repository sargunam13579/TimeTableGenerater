import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Send,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppState } from '../types/timetable';
import { buildFacultyEmailPayload, FacultyEmailMessage } from '../utils/emailTemplate';
import {
  CloudEmailServerHealth,
  fetchEmailServerHealth,
  GoogleAuthSession,
  isGoogleSessionValid,
  sendViaCloudEmailApi,
} from '../utils/gmailApi';
import { GoogleAccountPanel, GoogleLogoIcon } from './GoogleAuthModal';

type EmailScope = 'all' | 'department' | 'single';
type AuthMethod = 'google' | 'smtp';

interface SendResultItem {
  to: string;
  facultyName: string;
  facultyCode: string;
  error?: string;
}

interface EmailFacultyModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  initialFacultyId?: string;
  googleAuth: GoogleAuthSession | null;
  googleClientId: string;
  onGoogleClientIdChange: (value: string) => void;
  onGoogleSignIn: (prompt?: '' | 'consent' | 'select_account') => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  googleSigningIn: boolean;
  googleAuthError: string | null;
}

const PROVIDER_LABELS: Record<string, string> = {
  brevo: 'Brevo',
  resend: 'Resend',
  smtp: 'Server SMTP',
};

export const EmailFacultyModal: React.FC<EmailFacultyModalProps> = ({
  isOpen,
  onClose,
  state,
  initialFacultyId,
  googleAuth,
  googleClientId,
  onGoogleClientIdChange,
  onGoogleSignIn,
  onGoogleSignOut,
  googleSigningIn,
  googleAuthError,
}) => {
  const [authMethod, setAuthMethod] = useState<AuthMethod>('google');
  const [healthLoading, setHealthLoading] = useState(true);
  const [serverHealth, setServerHealth] = useState<CloudEmailServerHealth>({
    online: false,
    cloudEmailConfigured: false,
    provider: null,
  });
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('');

  const [scope, setScope] = useState<EmailScope>('all');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');

  const [verifyState, setVerifyState] = useState<{
    loading: boolean;
    ok?: boolean;
    message?: string;
  }>({ loading: false });

  const [sending, setSending] = useState(false);
  const [sendResults, setSendResults] = useState<{
    sent: SendResultItem[];
    failed: SendResultItem[];
    error?: string;
  } | null>(null);

  const [showPreview, setShowPreview] = useState(false);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const f of state.faculty) {
      if (f.department.trim()) set.add(f.department.trim().toUpperCase());
    }
    return Array.from(set).sort();
  }, [state.faculty]);

  useEffect(() => {
    if (!isOpen) return;
    setSendResults(null);
    setVerifyState({ loading: false });
    setShowPreview(false);

    if (initialFacultyId && state.faculty.some((f) => f.id === initialFacultyId)) {
      setScope('single');
      setSelectedFacultyId(initialFacultyId);
    } else {
      setScope('all');
      setSelectedFacultyId(state.faculty[0]?.id ?? '');
    }

    setSelectedDept((prev) =>
      prev && departments.includes(prev) ? prev : departments[0] ?? ''
    );

    let active = true;
    setHealthLoading(true);
    fetchEmailServerHealth().then((health) => {
      if (!active) return;
      setServerHealth(health);
      setHealthLoading(false);
    });

    return () => {
      active = false;
    };
  }, [isOpen, initialFacultyId, state.faculty, departments]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending && !googleSigningIn) onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, sending, googleSigningIn, onClose]);

  const recipientAnalysis = useMemo(() => {
    const targetFaculty = state.faculty.filter((f) => {
      if (scope === 'single') return f.id === selectedFacultyId;
      if (scope === 'department') {
        return f.department.trim().toUpperCase() === selectedDept.trim().toUpperCase();
      }
      return true;
    });

    const entryCountByFaculty = new Map<string, number>();
    for (const entry of state.entries) {
      entryCountByFaculty.set(
        entry.facultyId,
        (entryCountByFaculty.get(entry.facultyId) ?? 0) + 1
      );
    }

    const messages: FacultyEmailMessage[] = [];
    const missingEmail: typeof state.faculty = [];
    const noClasses: typeof state.faculty = [];

    for (const fac of targetFaculty) {
      const count = entryCountByFaculty.get(fac.id) ?? 0;
      if (count === 0) {
        noClasses.push(fac);
        continue;
      }
      const payload = buildFacultyEmailPayload(state, fac);
      if (!payload) {
        missingEmail.push(fac);
      } else {
        messages.push(payload);
      }
    }

    return { targetFaculty, messages, missingEmail, noClasses };
  }, [state, scope, selectedDept, selectedFacultyId]);

  if (!isOpen) return null;

  const googleConnected = isGoogleSessionValid(googleAuth);
  const canSmtpAuth = Boolean(smtpUser.trim() && smtpPass);
  const canSend =
    recipientAnalysis.messages.length > 0 &&
    !sending &&
    serverHealth.online &&
    (authMethod === 'google'
      ? googleConnected && serverHealth.cloudEmailConfigured
      : canSmtpAuth);

  const handleVerifyLogin = async () => {
    if (!canSmtpAuth) return;
    setVerifyState({ loading: true });
    try {
      const res = await fetch('/api/email/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          smtpUser: smtpUser.trim(),
          smtpPass,
          smtpHost: smtpHost.trim() || undefined,
          smtpPort: smtpPort ? Number(smtpPort) : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setVerifyState({ loading: false, ok: true, message: 'SMTP login verified successfully!' });
      } else {
        setVerifyState({
          loading: false,
          ok: false,
          message: data.error || 'Verification failed.',
        });
      }
    } catch {
      setVerifyState({
        loading: false,
        ok: false,
        message: 'Could not reach email server. Start it with: npm run email-server',
      });
    }
  };

  const handleSendEmails = async () => {
    if (!canSend) return;
    setSending(true);
    setSendResults(null);

    try {
      if (authMethod === 'google' && googleAuth) {
        const result = await sendViaCloudEmailApi(
          googleAuth.accessToken,
          state.settings.collegeName,
          recipientAnalysis.messages
        );

        if (result.authExpired) {
          await onGoogleSignOut();
          setSendResults({
            sent: result.sent,
            failed: result.failed,
            error:
              result.error || 'Google session expired. Please continue with Google again.',
          });
        } else {
          setSendResults({
            sent: result.sent,
            failed: result.failed,
            error: result.error,
          });
        }
        return;
      }

      const res = await fetch('/api/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          smtpUser: smtpUser.trim(),
          smtpPass,
          smtpHost: smtpHost.trim() || undefined,
          smtpPort: smtpPort ? Number(smtpPort) : undefined,
          messages: recipientAnalysis.messages,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSendResults({
          sent: Array.isArray(data.sent) ? data.sent : [],
          failed: Array.isArray(data.failed) ? data.failed : [],
        });
      } else {
        setSendResults({
          sent: [],
          failed: [],
          error: data.error || 'Failed to send emails.',
        });
      }
    } catch {
      setSendResults({
        sent: [],
        failed: [],
        error: 'Could not reach email server. Make sure npm run email-server is running.',
      });
    } finally {
      setSending(false);
    }
  };

  const sampleMessage = recipientAnalysis.messages[0] ?? null;
  const providerDisplay = serverHealth.provider
    ? PROVIDER_LABELS[serverHealth.provider] ?? serverHealth.provider
    : '';

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Email Faculty Timetables
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Send individual HTML timetables via Google Login or Manual SMTP
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={sending || googleSigningIn}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Delivery Method Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setAuthMethod('google');
                setSendResults(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                authMethod === 'google'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <GoogleLogoIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Continue with Google</span>
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setAuthMethod('smtp');
                setSendResults(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                authMethod === 'smtp'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Server className="h-3.5 w-3.5 shrink-0" />
              <span>Manual SMTP</span>
            </button>
          </div>

          {authMethod === 'google' ? (
            <div className="space-y-3">
              <GoogleAccountPanel
                googleAuth={googleAuth}
                googleClientId={googleClientId}
                onGoogleClientIdChange={onGoogleClientIdChange}
                onGoogleSignIn={onGoogleSignIn}
                onGoogleSignOut={onGoogleSignOut}
                googleSigningIn={googleSigningIn}
                googleAuthError={googleAuthError}
              />

              {/* Cloud Delivery Status Banner */}
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  healthLoading
                    ? 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300'
                    : serverHealth.online && serverHealth.cloudEmailConfigured
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300'
                }`}
              >
                <Cloud className="mt-0.5 h-4 w-4 shrink-0" />
                {healthLoading ? (
                  <span>Checking cloud email status...</span>
                ) : !serverHealth.online ? (
                  <span>
                    Email server offline. Start with{' '}
                    <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
                      npm run email-server
                    </code>{' '}
                    and reopen this modal.
                  </span>
                ) : serverHealth.cloudEmailConfigured ? (
                  <span>
                    Cloud Mail Ready (via <strong>{providerDisplay}</strong>
                    {googleAuth?.email
                      ? ` • Replies go to ${googleAuth.email}`
                      : ' • Replies go to your Google email'}
                    )
                  </span>
                ) : (
                  <span>
                    Cloud mail provider not configured yet on server. Add{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
                      BREVO_API_KEY
                    </code>{' '}
                    +{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
                      EMAIL_FROM
                    </code>{' '}
                    (free 300/day),{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
                      RESEND_API_KEY
                    </code>
                    , or{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
                      SMTP_USER
                    </code>{' '}
                    +{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
                      SMTP_PASS
                    </code>{' '}
                    in <code>.env.local</code> / Render — or use the{' '}
                    <strong>Manual SMTP</strong> tab.
                  </span>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Email Server Status */}
              <div
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  healthLoading
                    ? 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300'
                    : serverHealth.online
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300'
                }`}
              >
                <Server className="h-4 w-4 shrink-0" />
                {healthLoading && <span>Checking email server status...</span>}
                {!healthLoading && serverHealth.online && (
                  <span>Email Server Connected (ready to send)</span>
                )}
                {!healthLoading && !serverHealth.online && (
                  <span>
                    Email server is offline. Run{' '}
                    <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
                      npm run email-server
                    </code>{' '}
                    in a terminal and reopen this modal.
                  </span>
                )}
              </div>

              {/* Sender SMTP Credentials */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Sender Gmail
                    </label>
                    <input
                      type="email"
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      placeholder="coordinator@gmail.com"
                      autoComplete="username"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Gmail App Password
                    </label>
                    <input
                      type="password"
                      value={smtpPass}
                      onChange={(e) => setSmtpPass(e.target.value)}
                      placeholder="16-character app password"
                      autoComplete="current-password"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Use a 16-character <strong>Google App Password</strong> (not your normal Gmail
                  password). Generate one at{' '}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    myaccount.google.com/apppasswords
                  </a>{' '}
                  (requires 2-Step Verification). Credentials stay only in memory and are never saved.
                </p>

                {/* Advanced SMTP toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    {showAdvanced ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    Advanced SMTP (Non-Gmail)
                  </button>

                  <button
                    type="button"
                    disabled={!canSmtpAuth || !serverHealth.online || verifyState.loading}
                    onClick={handleVerifyLogin}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {verifyState.loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    Verify Login
                  </button>
                </div>

                {showAdvanced && (
                  <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        SMTP Host
                      </label>
                      <input
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="smtp.gmail.com"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        SMTP Port
                      </label>
                      <input
                        type="number"
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(e.target.value)}
                        placeholder="465"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {verifyState.message && (
                  <div
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                      verifyState.ok
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                    }`}
                  >
                    {verifyState.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{verifyState.message}</span>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Scope Selector */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recipients
              </label>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(
                  [
                    { id: 'all', label: 'All Faculty' },
                    { id: 'department', label: 'Department' },
                    { id: 'single', label: 'Single Faculty' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScope(item.id)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                      scope === item.id
                        ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {scope === 'department' && (
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            )}

            {scope === 'single' && (
              <select
                value={selectedFacultyId}
                onChange={(e) => setSelectedFacultyId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {state.faculty.map((fac) => (
                  <option key={fac.id} value={fac.id}>
                    {fac.name} ({fac.code}) — {fac.email || 'No email'}
                  </option>
                ))}
              </select>
            )}

            {/* Live Summary Counts */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                  {recipientAnalysis.messages.length}
                </div>
                <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80">
                  Ready to send
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                <div className="text-lg font-bold text-amber-700 dark:text-amber-300">
                  {recipientAnalysis.missingEmail.length}
                </div>
                <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80">
                  Missing email
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="text-lg font-bold text-slate-700 dark:text-slate-200">
                  {recipientAnalysis.noClasses.length}
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  No classes scheduled
                </div>
              </div>
            </div>

            {recipientAnalysis.missingEmail.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-300">
                <strong>Missing Gmail/Email:</strong>{' '}
                {recipientAnalysis.missingEmail
                  .slice(0, 5)
                  .map((f) => `${f.name} (${f.code})`)
                  .join(', ')}
                {recipientAnalysis.missingEmail.length > 5
                  ? ` +${recipientAnalysis.missingEmail.length - 5} more`
                  : ''}
              </div>
            )}

            {/* Preview Toggle */}
            {sampleMessage && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {showPreview ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  {showPreview ? 'Hide Email Preview' : 'Preview Email'} ({sampleMessage.facultyCode}
                  )
                </button>

                {showPreview && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700">
                    <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <strong>To:</strong> {sampleMessage.to} &nbsp;|&nbsp;{' '}
                      <strong>Subject:</strong> {sampleMessage.subject}
                    </div>
                    <iframe
                      title="Email timetable preview"
                      srcDoc={sampleMessage.html}
                      className="h-72 w-full border-0 bg-white"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Send Results */}
          {sendResults && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
              {sendResults.error && (
                <div className="flex items-center gap-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{sendResults.error}</span>
                </div>
              )}
              {(sendResults.sent.length > 0 || sendResults.failed.length > 0) && (
                <>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Sent: {sendResults.sent.length}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        sendResults.failed.length > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <AlertCircle className="h-4 w-4" />
                      Failed: {sendResults.failed.length}
                    </span>
                  </div>
                  {sendResults.failed.length > 0 && (
                    <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-[11px] text-rose-600 dark:text-rose-400">
                      {sendResults.failed.map((item, idx) => (
                        <li key={`${item.to}-${idx}`}>
                          <strong>
                            {item.facultyName || item.facultyCode} ({item.to}):
                          </strong>{' '}
                          {item.error}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/80">
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!canSend}
            onClick={handleSendEmails}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Send Emails ({recipientAnalysis.messages.length})
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
