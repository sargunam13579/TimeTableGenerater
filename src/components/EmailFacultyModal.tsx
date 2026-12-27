import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Mail,
  Send,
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

type EmailScope = 'all' | 'department' | 'single';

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
  onGoogleSignOut: () => Promise<void>;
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
  onGoogleSignOut,
}) => {
  const [healthLoading, setHealthLoading] = useState(true);
  const [serverHealth, setServerHealth] = useState<CloudEmailServerHealth>({
    online: false,
    cloudEmailConfigured: false,
    provider: null,
  });

  const [scope, setScope] = useState<EmailScope>('all');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');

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
      if (e.key === 'Escape' && !sending) onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, sending, onClose]);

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
  const canSend =
    googleConnected &&
    serverHealth.online &&
    serverHealth.cloudEmailConfigured &&
    recipientAnalysis.messages.length > 0 &&
    !sending;

  const handleSendEmails = async () => {
    if (!canSend || !googleAuth) return;
    setSending(true);
    setSendResults(null);

    try {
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
    } catch {
      setSendResults({
        sent: [],
        failed: [],
        error: 'Could not reach email server. Please try again.',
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
                Send individual PDF timetables directly to faculty email addresses
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Compact Cloud Delivery Status Bar */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              healthLoading
                ? 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300'
                : serverHealth.online && serverHealth.cloudEmailConfigured
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Cloud className="h-4 w-4 shrink-0" />
              {healthLoading ? (
                <span>Checking email service...</span>
              ) : !serverHealth.online ? (
                <span>Email service offline. Please try again in a moment.</span>
              ) : serverHealth.cloudEmailConfigured ? (
                <span className="truncate">
                  Ready (via <strong>{providerDisplay}</strong>)
                  {googleAuth?.email ? ` • Replies: ${googleAuth.email}` : ''}
                </span>
              ) : (
                <span>Cloud mail service is not configured on the server yet.</span>
              )}
            </div>

            {serverHealth.online && serverHealth.cloudEmailConfigured && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                <FileText className="h-3 w-3" />
                PDF Attached
              </span>
            )}
          </div>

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
                <strong>Missing Email:</strong>{' '}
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
                  {showPreview ? 'Hide Preview' : 'Preview Email'} ({sampleMessage.facultyCode})
                </button>

                {showPreview && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <span className="truncate">
                        <strong>To:</strong> {sampleMessage.to} &nbsp;|&nbsp;{' '}
                        <strong>Subject:</strong> {sampleMessage.subject}
                      </span>
                      {sampleMessage.pdfData && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                          <FileText className="h-3 w-3" />
                          {sampleMessage.pdfData.filename}
                        </span>
                      )}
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
                Sending PDFs...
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
