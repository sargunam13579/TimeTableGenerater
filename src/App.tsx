import { useEffect, useMemo, useRef, useState } from 'react';
import { Cloud, CloudOff, Loader2, Menu, RefreshCw, X } from 'lucide-react';
import { EMPTY_STATE } from './data/sampleData';
import { detectClashes, generateTimetable, moveEntryBlock } from './engine/solver';
import { AppState, DayOfWeek, GenerationResult } from './types/timetable';
import {
  loadSavedState,
  loadTheme,
  saveState,
  saveTheme,
} from './utils/storage';
import {
  fetchCloudState,
  hasMeaningfulState,
  saveCloudState,
} from './utils/cloudStorage';
import { NavTab, Sidebar } from './components/Sidebar';
import { GoogleAuthModal } from './components/GoogleAuthModal';
import { LoginGate } from './components/LoginGate';
import {
  GoogleAuthSession,
  isGoogleSessionValid,
  isValidGoogleClientId,
  loadGoogleClientId,
  saveGoogleClientId,
  signInWithGoogle,
  signOutGoogle,
} from './utils/gmailApi';
import { OverviewDashboard } from './components/OverviewDashboard';
import { TimetableView } from './components/TimetableView';
import { SectionsManager } from './components/managers/SectionsManager';
import { FacultyManager } from './components/managers/FacultyManager';
import { SubjectsManager } from './components/managers/SubjectsManager';
import { RoomsManager } from './components/managers/RoomsManager';
import { AllocationsManager } from './components/managers/AllocationsManager';
import { SettingsManager } from './components/managers/SettingsManager';

export function App() {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [loadedForEmail, setLoadedForEmail] = useState<string | null>(null);
  const [cloudHydratedForEmail, setCloudHydratedForEmail] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'idle' | 'loading' | 'saving' | 'saved' | 'local_only' | 'error'
  >('idle');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudSyncTick, setCloudSyncTick] = useState(0);
  const skipNextCloudSaveRef = useRef(false);

  const [activeTab, setActiveTab] = useState<NavTab>('timetable');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [lastResult, setLastResult] = useState<GenerationResult | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [googleAuth, setGoogleAuth] = useState<GoogleAuthSession | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string>(() => loadGoogleClientId());
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);

  const handleGoogleClientIdChange = (value: string) => {
    setGoogleClientId(value);
    saveGoogleClientId(value);
    setGoogleAuthError(null);
  };

  const handleGoogleSignIn = async (
    prompt: '' | 'consent' | 'select_account' = 'select_account',
    openModalOnError = false
  ) => {
    setGoogleAuthError(null);
    if (!isValidGoogleClientId(googleClientId)) {
      setGoogleAuthError(
        'Paste your Google OAuth Client ID (.apps.googleusercontent.com) first.'
      );
      if (openModalOnError) setGoogleModalOpen(true);
      return;
    }

    setGoogleSigningIn(true);
    try {
      const session = await signInWithGoogle(googleClientId, { prompt });
      setGoogleAuth(session);
      setGoogleAuthError(null);
    } catch (err) {
      setGoogleAuthError(
        err instanceof Error ? err.message : 'Google Sign-In failed.'
      );
      if (openModalOnError) setGoogleModalOpen(true);
    } finally {
      setGoogleSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    const token = googleAuth?.accessToken;
    setGoogleAuth(null);
    setGoogleAuthError(null);
    await signOutGoogle(token);
  };

  const googleConnected = isGoogleSessionValid(googleAuth);
  const activeEmail = googleConnected && googleAuth ? googleAuth.email.trim().toLowerCase() : null;

  useEffect(() => {
    if (!activeEmail || !googleAuth?.accessToken) {
      if (loadedForEmail !== null || cloudHydratedForEmail !== null) {
        setState(EMPTY_STATE);
        setLoadedForEmail(null);
        setCloudHydratedForEmail(null);
        setCloudSyncStatus('idle');
        setCloudSyncError(null);
        setLastResult(null);
        setGoogleModalOpen(false);
        skipNextCloudSaveRef.current = false;
      }
      return;
    }

    let cancelled = false;
    const localData = loadSavedState(activeEmail);
    skipNextCloudSaveRef.current = true;
    setState(localData);
    setLoadedForEmail(activeEmail);
    setCloudHydratedForEmail(null);
    setCloudSyncStatus('loading');
    setCloudSyncError(null);
    setLastResult(null);

    const token = googleAuth.accessToken;
    void fetchCloudState(token).then(async (res) => {
      if (cancelled) return;

      if (res.authExpired) {
        await handleGoogleSignOut();
        return;
      }

      if (res.error) {
        setCloudSyncStatus('error');
        setCloudSyncError(res.error);
        setCloudHydratedForEmail(activeEmail);
        return;
      }

      if (!res.configured) {
        setCloudSyncStatus('local_only');
        setCloudSyncError(null);
        setCloudHydratedForEmail(activeEmail);
        return;
      }

      if (res.found && res.state) {
        skipNextCloudSaveRef.current = true;
        setState(res.state);
        saveState(res.state, activeEmail);
        setCloudSyncStatus('saved');
        setCloudSyncError(null);
        setCloudHydratedForEmail(activeEmail);
        return;
      }

      // First cloud login for this email: auto-migrate any existing local data to Supabase
      if (hasMeaningfulState(localData)) {
        setCloudSyncStatus('saving');
        const uploadRes = await saveCloudState(token, localData);
        if (cancelled) return;
        if (uploadRes.authExpired) {
          await handleGoogleSignOut();
          return;
        }
        if (uploadRes.error) {
          setCloudSyncStatus('error');
          setCloudSyncError(uploadRes.error);
        } else {
          setCloudSyncStatus(uploadRes.configured ? 'saved' : 'local_only');
          setCloudSyncError(null);
        }
      } else {
        setCloudSyncStatus('saved');
        setCloudSyncError(null);
      }

      setCloudHydratedForEmail(activeEmail);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEmail, cloudSyncTick]);

  useEffect(() => {
    if (activeEmail && loadedForEmail === activeEmail) {
      saveState(state, activeEmail);
    }
  }, [state, activeEmail, loadedForEmail]);

  useEffect(() => {
    if (!activeEmail || !googleAuth?.accessToken) return;
    if (cloudHydratedForEmail !== activeEmail) return;
    if (cloudSyncStatus === 'local_only') return;

    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }

    let cancelled = false;
    const token = googleAuth.accessToken;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setCloudSyncStatus('saving');
      setCloudSyncError(null);
      void saveCloudState(token, state).then(async (res) => {
        if (cancelled) return;
        if (res.authExpired) {
          await handleGoogleSignOut();
          return;
        }
        if (res.error) {
          setCloudSyncStatus('error');
          setCloudSyncError(res.error);
          return;
        }
        if (!res.configured) {
          setCloudSyncStatus('local_only');
          return;
        }
        setCloudSyncStatus('saved');
      });
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, activeEmail, cloudHydratedForEmail]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  const clashes = useMemo(() => detectClashes(state), [state]);

  const handleGenerate = () => {
    const result = generateTimetable(state, { preserveLocked: true });
    setLastResult(result);
    setState((prev) => ({
      ...prev,
      entries: result.entries,
      lastGeneratedAt: new Date().toISOString(),
    }));
  };

  const handleClearUnlocked = () => {
    setLastResult(null);
    setState((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.locked),
    }));
  };

  const handleMoveBlock = (blockId: string, day: DayOfWeek, startPeriod: number) => {
    setState((prev) => {
      const moved = moveEntryBlock(prev, blockId, day, startPeriod);
      return { ...prev, entries: moved.entries };
    });
  };

  const handleToggleLockBlock = (blockId: string) => {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.blockId === blockId ? { ...e, locked: !e.locked } : e
      ),
    }));
  };

  const handleDeleteBlock = (blockId: string) => {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.blockId !== blockId),
    }));
  };

  const handleClearAll = () => {
    setLastResult(null);
    setState(EMPTY_STATE);
  };

  const sidebarNode = (
    <Sidebar
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        setMobileMenuOpen(false);
      }}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      clashCount={clashes.filter((c) => c.severity === 'error').length}
      counts={{
        sections: state.sections.length,
        faculty: state.faculty.length,
        subjects: state.subjects.length,
        rooms: state.rooms.length,
        allocations: state.allocations.length,
      }}
      onClearAll={handleClearAll}
    />
  );

  if (!googleConnected || !googleAuth) {
    return (
      <LoginGate
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        googleClientId={googleClientId}
        onGoogleClientIdChange={handleGoogleClientIdChange}
        onGoogleSignIn={handleGoogleSignIn}
        googleSigningIn={googleSigningIn}
        googleAuthError={googleAuthError}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex">{sidebarNode}</div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-full">
            {sidebarNode}
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="ml-2 mt-3 h-9 w-9 rounded-lg bg-white p-2 text-slate-700 shadow dark:bg-slate-800 dark:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Mobile / Breadcrumb Bar */}
        <header className="no-print flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-600 md:hidden dark:border-slate-700 dark:text-slate-300"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {state.settings.collegeName || 'College Timetable Generator'}
              </div>
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                {state.settings.collegeCode
                  ? `Code: ${state.settings.collegeCode}`
                  : 'Configure timing & academic data manually'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden items-center gap-3 text-xs text-slate-500 lg:flex dark:text-slate-400">
              <span>{state.sections.length} Sections</span>
              <span>•</span>
              <span>{state.faculty.length} Faculty</span>
              <span>•</span>
              <span>{state.rooms.length} Rooms</span>
            </div>

            {(cloudSyncStatus === 'loading' || cloudSyncStatus === 'saving') && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span className="hidden sm:inline">
                  {cloudSyncStatus === 'loading' ? 'Loading...' : 'Syncing...'}
                </span>
              </span>
            )}

            {cloudSyncStatus === 'saved' && (
              <span
                title="Synced to Supabase cloud database"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <Cloud className="h-3 w-3" />
                <span className="hidden sm:inline">Cloud Saved</span>
              </span>
            )}

            {cloudSyncStatus === 'local_only' && (
              <span
                title="Supabase is not configured on the server yet; data is saved in this browser only."
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <CloudOff className="h-3 w-3" />
                <span className="hidden sm:inline">Local Only</span>
              </span>
            )}

            {cloudSyncStatus === 'error' && (
              <button
                type="button"
                onClick={() => setCloudSyncTick((t) => t + 1)}
                title={cloudSyncError || 'Cloud sync failed — click to retry'}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <RefreshCw className="h-3 w-3" />
                <span className="hidden sm:inline">Sync Error — Retry</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setGoogleModalOpen(true)}
              title={`Signed in as ${googleAuth.email}`}
              className="inline-flex max-w-[220px] items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
              <span className="truncate">{googleAuth.email}</span>
            </button>
          </div>
        </header>

        {cloudSyncStatus === 'error' && cloudSyncError && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800 sm:px-6 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200">
            <div className="min-w-0 flex-1">
              <strong className="font-semibold">Cloud Sync Error:</strong>{' '}
              <span className="break-words">{cloudSyncError}</span>
            </div>
            <button
              type="button"
              onClick={() => setCloudSyncTick((t) => t + 1)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            {activeTab === 'timetable' && (
              <TimetableView
                state={state}
                clashes={clashes}
                lastResult={lastResult}
                onGenerate={handleGenerate}
                onClearUnlocked={handleClearUnlocked}
                onMoveBlock={handleMoveBlock}
                onToggleLockBlock={handleToggleLockBlock}
                onDeleteBlock={handleDeleteBlock}
                onNavigate={setActiveTab}
                googleAuth={googleAuth}
                googleClientId={googleClientId}
                onGoogleClientIdChange={handleGoogleClientIdChange}
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleSignOut={handleGoogleSignOut}
                googleSigningIn={googleSigningIn}
                googleAuthError={googleAuthError}
              />
            )}

            {activeTab === 'overview' && (
              <OverviewDashboard
                state={state}
                clashes={clashes}
                onGenerate={handleGenerate}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'sections' && (
              <SectionsManager
                sections={state.sections}
                onChange={(sections) => setState((prev) => ({ ...prev, sections }))}
              />
            )}

            {activeTab === 'faculty' && (
              <FacultyManager
                faculty={state.faculty}
                subjects={state.subjects}
                sections={state.sections}
                settings={state.settings}
                onChange={(faculty) => setState((prev) => ({ ...prev, faculty }))}
              />
            )}

            {activeTab === 'subjects' && (
              <SubjectsManager
                subjects={state.subjects}
                faculty={state.faculty}
                sections={state.sections}
                onChange={(subjects) => setState((prev) => ({ ...prev, subjects }))}
              />
            )}

            {activeTab === 'rooms' && (
              <RoomsManager
                rooms={state.rooms}
                onChange={(rooms) => setState((prev) => ({ ...prev, rooms }))}
              />
            )}

            {activeTab === 'allocations' && (
              <AllocationsManager
                allocations={state.allocations}
                sections={state.sections}
                subjects={state.subjects}
                faculty={state.faculty}
                rooms={state.rooms}
                onChange={(allocations) => setState((prev) => ({ ...prev, allocations }))}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsManager
                settings={state.settings}
                onChange={(settings) => setState((prev) => ({ ...prev, settings }))}
              />
            )}
          </div>
        </main>
      </div>

      <GoogleAuthModal
        isOpen={googleModalOpen}
        onClose={() => setGoogleModalOpen(false)}
        googleAuth={googleAuth}
        googleClientId={googleClientId}
        onGoogleClientIdChange={handleGoogleClientIdChange}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        googleSigningIn={googleSigningIn}
        googleAuthError={googleAuthError}
      />
    </div>
  );
}

export default App;
