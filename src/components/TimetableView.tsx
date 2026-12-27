import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Eraser,
  Lock,
  Mail,
  Move,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  AppState,
  ClashIssue,
  DayOfWeek,
  Faculty,
  GenerationResult,
  TimetableEntry,
  UnplacedTask,
} from '../types/timetable';
import { SUBJECT_COLOR_MAP } from '../utils/colors';
import { downloadTimetableCsv } from '../utils/storage';
import { OWN_CLASSROOM_ID } from '../engine/solver';
import { EmailFacultyModal } from './EmailFacultyModal';
import { NavTab } from './Sidebar';
import { GoogleAuthSession } from '../utils/gmailApi';

type ViewMode = 'section' | 'faculty' | 'room';

interface FacultySearchDropdownProps {
  faculty: Faculty[];
  selectedId: string;
  onSelect: (id: string) => void;
}

const FacultySearchDropdown: React.FC<FacultySearchDropdownProps> = ({
  faculty,
  selectedId,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = faculty.find((f) => f.id === selectedId);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faculty;
    return faculty.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q)
    );
  }, [faculty, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={faculty.length === 0}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-w-[230px] items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
      >
        <span className="truncate">
          {faculty.length === 0
            ? 'No faculty added'
            : selected
            ? `${selected.name} (${selected.code})`
            : 'Select faculty'}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute left-0 z-30 mt-1.5 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-2 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search faculty name, code, dept..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-7 pl-8 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.map((f) => {
              const isSelected = f.id === selectedId;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    onSelect(f.id);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate">{f.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {f.code} • {f.department}
                    </div>
                  </div>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                No faculty matching &quot;{query}&quot;
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface TimetableViewProps {
  state: AppState;
  clashes: ClashIssue[];
  lastResult: GenerationResult | null;
  onGenerate: () => void;
  onClearUnlocked: () => void;
  onMoveBlock: (blockId: string, day: DayOfWeek, startPeriod: number) => void;
  onToggleLockBlock: (blockId: string) => void;
  onDeleteBlock: (blockId: string) => void;
  onNavigate: (tab: NavTab) => void;
  googleAuth: GoogleAuthSession | null;
  googleClientId: string;
  onGoogleClientIdChange: (value: string) => void;
  onGoogleSignIn: (prompt?: '' | 'consent' | 'select_account') => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  googleSigningIn: boolean;
  googleAuthError: string | null;
}

export const TimetableView: React.FC<TimetableViewProps> = ({
  state,
  clashes,
  lastResult,
  onGenerate,
  onClearUnlocked,
  onMoveBlock,
  onToggleLockBlock,
  onDeleteBlock,
  onNavigate,
  googleAuth,
  googleClientId,
  onGoogleClientIdChange,
  onGoogleSignIn,
  onGoogleSignOut,
  googleSigningIn,
  googleAuthError,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('section');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    state.sections[0]?.id ?? ''
  );
  const [selectedFacultyId, setSelectedFacultyId] = useState<string>(
    state.faculty[0]?.id ?? ''
  );
  const [selectedRoomId, setSelectedRoomId] = useState<string>(state.rooms[0]?.id ?? '');
  const [movingBlockId, setMovingBlockId] = useState<string | null>(null);
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const activeSectionId = state.sections.some((s) => s.id === selectedSectionId)
    ? selectedSectionId
    : state.sections[0]?.id ?? '';
  const activeFacultyId = state.faculty.some((f) => f.id === selectedFacultyId)
    ? selectedFacultyId
    : state.faculty[0]?.id ?? '';
  const activeRoomId = state.rooms.some((r) => r.id === selectedRoomId)
    ? selectedRoomId
    : state.rooms[0]?.id ?? '';

  const activeSectionObj = useMemo(
    () => state.sections.find((s) => s.id === activeSectionId) ?? state.sections[0],
    [state.sections, activeSectionId]
  );

  const availableYears = useMemo(
    () => Array.from(new Set(state.sections.map((s) => s.year))).sort((a, b) => a - b),
    [state.sections]
  );

  const selectedYear = activeSectionObj?.year ?? availableYears[0] ?? 1;

  const availableDepartmentsForYear = useMemo(
    () =>
      Array.from(
        new Set(
          state.sections
            .filter((s) => s.year === selectedYear)
            .map((s) => s.department)
        )
      ).sort(),
    [state.sections, selectedYear]
  );

  const selectedDepartment =
    activeSectionObj?.department ?? availableDepartmentsForYear[0] ?? '';

  const availableSectionsForDept = useMemo(
    () =>
      state.sections
        .filter((s) => s.year === selectedYear && s.department === selectedDepartment)
        .sort((a, b) => a.section.localeCompare(b.section)),
    [state.sections, selectedYear, selectedDepartment]
  );

  const romanYear = (y: number) => ['I', 'II', 'III', 'IV', 'V'][y - 1] ?? String(y);

  const handleYearChange = (nextYear: number) => {
    const matchSameDept = state.sections.find(
      (s) => s.year === nextYear && s.department === selectedDepartment
    );
    const firstInYear = state.sections.find((s) => s.year === nextYear);
    if (matchSameDept) setSelectedSectionId(matchSameDept.id);
    else if (firstInYear) setSelectedSectionId(firstInYear.id);
  };

  const handleDeptChange = (nextDept: string) => {
    const matchSameSec = state.sections.find(
      (s) =>
        s.year === selectedYear &&
        s.department === nextDept &&
        s.section === activeSectionObj?.section
    );
    const firstInDept = state.sections.find(
      (s) => s.year === selectedYear && s.department === nextDept
    );
    if (matchSameSec) setSelectedSectionId(matchSameSec.id);
    else if (firstInDept) setSelectedSectionId(firstInDept.id);
  };

  const sectionMap = useMemo(
    () => new Map(state.sections.map((s) => [s.id, s])),
    [state.sections]
  );
  const subjectMap = useMemo(
    () => new Map(state.subjects.map((s) => [s.id, s])),
    [state.subjects]
  );
  const facultyMap = useMemo(
    () => new Map(state.faculty.map((f) => [f.id, f])),
    [state.faculty]
  );
  const roomMap = useMemo(() => new Map(state.rooms.map((r) => [r.id, r])), [state.rooms]);

  const clashEntryIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of clashes) {
      for (const id of c.entryIds) set.add(id);
    }
    return set;
  }, [clashes]);

  const filteredEntries = useMemo(() => {
    if (viewMode === 'section') {
      return state.entries.filter((e) => e.sectionId === activeSectionId);
    }
    if (viewMode === 'faculty') {
      return state.entries.filter((e) => e.facultyId === activeFacultyId);
    }
    return state.entries.filter((e) => e.roomId === activeRoomId);
  }, [state.entries, viewMode, activeSectionId, activeFacultyId, activeRoomId]);

  const activeEntityTitle = useMemo(() => {
    if (viewMode === 'section') return sectionMap.get(activeSectionId)?.label ?? 'Section';
    if (viewMode === 'faculty') return facultyMap.get(activeFacultyId)?.name ?? 'Faculty';
    return roomMap.get(activeRoomId)?.name ?? 'Room';
  }, [
    viewMode,
    activeSectionId,
    activeFacultyId,
    activeRoomId,
    sectionMap,
    facultyMap,
    roomMap,
  ]);

  // Build ordered columns including break & lunch dividers
  const columns = useMemo(() => {
    const cols: Array<
      | { kind: 'period'; periodIndex: number }
      | { kind: 'break'; label: string }
    > = [];
    for (const p of state.settings.periods) {
      cols.push({ kind: 'period', periodIndex: p.index });
      if (state.settings.breakAfterPeriods?.includes(p.index)) {
        cols.push({ kind: 'break', label: 'Break' });
      }
      if (state.settings.lunchAfterPeriod === p.index) {
        cols.push({ kind: 'break', label: 'Lunch' });
      }
    }
    return cols;
  }, [state.settings]);

  const canMergeBlockInView = (
    day: DayOfWeek,
    entry: TimetableEntry
  ): { mergeCount: number; skipRender: boolean } => {
    if (entry.span <= 1) return { mergeCount: 1, skipRender: false };

    const blockPeers = filteredEntries
      .filter((e) => e.blockId === entry.blockId && e.day === day)
      .sort((a, b) => a.periodIndex - b.periodIndex);

    if (blockPeers.length <= 1) return { mergeCount: 1, skipRender: false };

    // Check if the block crosses any break/lunch column or has another entry overlapping
    const minP = blockPeers[0].periodIndex;
    const maxP = blockPeers[blockPeers.length - 1].periodIndex;
    const crossesDivider =
      (state.settings.breakAfterPeriods ?? []).some(
        (brk) => minP <= brk && maxP > brk
      ) ||
      (state.settings.lunchAfterPeriod !== null &&
        minP <= state.settings.lunchAfterPeriod &&
        maxP > state.settings.lunchAfterPeriod);

    const hasOverlappingSlot = blockPeers.some((peer) => {
      const slotPeers = filteredEntries.filter(
        (e) => e.day === day && e.periodIndex === peer.periodIndex
      );
      return slotPeers.length > 1;
    });

    if (crossesDivider || hasOverlappingSlot) {
      return { mergeCount: 1, skipRender: false };
    }

    if (entry.periodIndex === minP) {
      return { mergeCount: blockPeers.length, skipRender: false };
    }
    return { mergeCount: 0, skipRender: true };
  };

  const handleDropOnCell = (day: DayOfWeek, periodIndex: number) => {
    const targetBlock = dragBlockId || movingBlockId;
    if (!targetBlock) return;
    onMoveBlock(targetBlock, day, periodIndex);
    setDragBlockId(null);
    setMovingBlockId(null);
  };

  const unplacedList: UnplacedTask[] = lastResult?.unplaced ?? [];
  const errorCount = clashes.filter((c) => c.severity === 'error').length;

  return (
    <div className="space-y-5">
      {/* Controls Header */}
      <div className="no-print flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          {/* View Mode Switcher */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'section', label: 'Section' },
                { id: 'faculty', label: 'Faculty' },
                { id: 'room', label: 'Room / Lab' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setViewMode(tab.id);
                  setMovingBlockId(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === tab.id
                    ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Entity Selector */}
          {viewMode === 'section' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Year"
                value={state.sections.length === 0 ? '' : selectedYear}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                disabled={state.sections.length === 0}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {state.sections.length === 0 ? (
                  <option value="">Year</option>
                ) : (
                  availableYears.map((y) => (
                    <option key={y} value={y}>
                      Year {y} ({romanYear(y)})
                    </option>
                  ))
                )}
              </select>

              <select
                aria-label="Department"
                value={state.sections.length === 0 ? '' : selectedDepartment}
                onChange={(e) => handleDeptChange(e.target.value)}
                disabled={state.sections.length === 0}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {state.sections.length === 0 ? (
                  <option value="">Department</option>
                ) : (
                  availableDepartmentsForYear.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))
                )}
              </select>

              <select
                aria-label="Section"
                value={activeSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
                disabled={state.sections.length === 0}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {state.sections.length === 0 ? (
                  <option value="">Section</option>
                ) : (
                  availableSectionsForDept.map((s) => (
                    <option key={s.id} value={s.id}>
                      Sec {s.section}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
          {viewMode === 'faculty' && (
            <FacultySearchDropdown
              faculty={state.faculty}
              selectedId={activeFacultyId}
              onSelect={setSelectedFacultyId}
            />
          )}
          {viewMode === 'room' && (
            <select
              value={activeRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              disabled={state.rooms.length === 0}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {state.rooms.length === 0 && <option value="">No rooms added</option>}
              {state.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.type ? ` (${r.type})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onGenerate}
            disabled={
              state.settings.days.length === 0 ||
              state.settings.periods.length === 0 ||
              state.allocations.length === 0
            }
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" />
            Auto-Generate
          </button>
          <button
            onClick={onClearUnlocked}
            disabled={state.entries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </button>
          <button
            onClick={() => downloadTimetableCsv(state, filteredEntries, activeEntityTitle)}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            onClick={() => window.print()}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={() => setEmailModalOpen(true)}
            disabled={state.entries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-40 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
          >
            <Mail className="h-3.5 w-3.5" />
            Email Faculty
          </button>
        </div>
      </div>

      {/* Status & Move Mode Strip */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {state.entries.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Click <strong>Auto-Generate</strong> to build your clash-free college schedule.
            </span>
          ) : errorCount === 0 && unplacedList.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Clash-Free Schedule • {state.entries.length} periods placed
              {lastResult ? ` in ${lastResult.stats.durationMs}ms` : ''}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              {clashes.length} conflict(s) detected
              {unplacedList.length > 0 ? ` • ${unplacedList.length} unplaced` : ''}
            </span>
          )}
        </div>

        {movingBlockId ? (
          <div className="flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200">
            <span>Move mode active: click any destination slot</span>
            <button
              onClick={() => setMovingBlockId(null)}
              className="font-bold underline"
            >
              Cancel
            </button>
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">
            Tip: Drag & drop blocks to adjust manually — clashes update live.
          </span>
        )}
      </div>

      {/* Print-only Institution Header */}
      <div className="hidden print-only mb-4 text-center">
        <h1 className="text-lg font-bold text-slate-900">{state.settings.collegeName}</h1>
        <div className="text-xs text-slate-600">
          {state.settings.collegeCode ? `${state.settings.collegeCode} • ` : ''}
          {viewMode.toUpperCase()} TIMETABLE: {activeEntityTitle}
        </div>
      </div>

      {/* Timetable Grid or Manual Setup Checklist */}
      {state.settings.days.length === 0 ||
      state.settings.periods.length === 0 ||
      state.sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Start Setting Up Your College Timetable
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-slate-500 dark:text-slate-400">
            Everything starts blank so you can enter your exact college details manually:
          </p>
          <div className="mx-auto mt-5 grid max-w-2xl grid-cols-1 gap-2.5 text-left sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                {
                  tab: 'settings',
                  title: '1. College Timing',
                  done: state.settings.days.length > 0 && state.settings.periods.length > 0,
                  detail: `${state.settings.days.length} days, ${state.settings.periods.length} periods`,
                },
                {
                  tab: 'sections',
                  title: '2. Department & Sections',
                  done: state.sections.length > 0,
                  detail: `${state.sections.length} added`,
                },
                {
                  tab: 'rooms',
                  title: '3. Rooms & Labs',
                  done: state.rooms.length > 0,
                  detail: `${state.rooms.length} shared (optional)`,
                },
                {
                  tab: 'faculty',
                  title: '4. Faculty',
                  done: state.faculty.length > 0,
                  detail: `${state.faculty.length} added`,
                },
                {
                  tab: 'subjects',
                  title: '5. Subjects & Labs',
                  done: state.subjects.length > 0,
                  detail: `${state.subjects.length} added`,
                },
                {
                  tab: 'allocations',
                  title: '6. Course Allocations',
                  done: state.allocations.length > 0,
                  detail: `${state.allocations.length} assigned`,
                },
              ] as const
            ).map((step) => (
              <button
                key={step.tab}
                onClick={() => onNavigate(step.tab)}
                className={`rounded-xl border p-3 transition hover:border-indigo-400 ${
                  step.done
                    ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                    : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                }`}
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">{step.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {step.detail}
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
      <div className="print-container overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50">
              <th className="w-24 border-r border-slate-200 px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Day
              </th>
              {columns.map((col, idx) => {
                if (col.kind === 'break') {
                  return (
                    <th
                      key={`brk-${idx}`}
                      className="w-8 border-r border-slate-200 bg-slate-100/80 px-1 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500"
                    >
                      {col.label}
                    </th>
                  );
                }
                const period = state.settings.periods[col.periodIndex];
                return (
                  <th
                    key={`p-${period.index}`}
                    className="border-r border-slate-200 px-2.5 py-2.5 text-center last:border-r-0 dark:border-slate-800"
                  >
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {period.label}
                    </div>
                    <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      {period.startTime}–{period.endTime}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {state.settings.days.map((day, dayIdx) => (
              <tr key={day} className="align-stretch">
                <td className="border-r border-slate-200 bg-slate-50/50 px-3 py-4 text-xs font-bold uppercase tracking-wider text-slate-700 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
                  {day}
                </td>
                {columns.map((col, colIdx) => {
                  if (col.kind === 'break') {
                    if (dayIdx > 0) return null;
                    return (
                      <td
                        key={`brk-cell-${colIdx}`}
                        rowSpan={state.settings.days.length}
                        className="border-r border-slate-200 bg-slate-100/60 text-center align-middle dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <div className="[writing-mode:vertical-rl] rotate-180 mx-auto text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400 dark:text-slate-500">
                          {col.label}
                        </div>
                      </td>
                    );
                  }

                  const pIdx = col.periodIndex;
                  const cellEntries = filteredEntries.filter(
                    (e) => e.day === day && e.periodIndex === pIdx
                  );

                  if (cellEntries.length === 1) {
                    const mergeInfo = canMergeBlockInView(day, cellEntries[0]);
                    if (mergeInfo.skipRender) return null;

                    const entry = cellEntries[0];
                    const sub = subjectMap.get(entry.subjectId);
                    const fac = facultyMap.get(entry.facultyId);
                    const sec = sectionMap.get(entry.sectionId);
                    const room = roomMap.get(entry.roomId);
                    const palette = sub ? SUBJECT_COLOR_MAP[sub.color] : SUBJECT_COLOR_MAP.indigo;
                    const hasClash = clashEntryIds.has(entry.id);
                    const isMovingThis = movingBlockId === entry.blockId;

                    return (
                      <td
                        key={`${day}-${pIdx}`}
                        colSpan={mergeInfo.mergeCount}
                        onDragOver={(e) => {
                          if (viewMode === 'section') e.preventDefault();
                        }}
                        onDrop={() => {
                          if (viewMode === 'section') handleDropOnCell(day, pIdx);
                        }}
                        onClick={() => {
                          if (movingBlockId && viewMode === 'section' && movingBlockId !== entry.blockId) {
                            handleDropOnCell(day, pIdx);
                          }
                        }}
                        className="border-r border-slate-200 p-1.5 last:border-r-0 dark:border-slate-800"
                      >
                        <div
                          draggable={viewMode === 'section' && !entry.locked}
                          onDragStart={() => setDragBlockId(entry.blockId)}
                          onDragEnd={() => setDragBlockId(null)}
                          className={`group relative flex h-full min-h-[76px] flex-col justify-between rounded-xl border p-2.5 transition ${
                            hasClash
                              ? 'border-rose-400 bg-rose-50/90 ring-2 ring-rose-400/40 dark:border-rose-700 dark:bg-rose-950/60'
                              : isMovingThis
                              ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/40 dark:bg-indigo-950/70'
                              : `${palette.bg} ${palette.border}`
                          }`}
                        >
                          {/* Top row: Subject + Type/Lab badge */}
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <div className={`text-xs font-bold leading-tight ${palette.text}`}>
                                {sub?.shortName ?? entry.subjectId}
                              </div>
                              <div className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                {sub?.code}
                                {entry.span > 1
                                  ? ` • ${entry.span}h ${
                                      sub?.type === 'integrated' ? 'Integrated' : 'Practical'
                                    }`
                                  : ''}
                              </div>
                            </div>

                            {/* Quick Hover Actions (hidden on print) */}
                            <div className="no-print flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                              <button
                                type="button"
                                title={entry.locked ? 'Unlock slot' : 'Lock slot'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleLockBlock(entry.blockId);
                                }}
                                className="rounded p-1 text-slate-500 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                {entry.locked ? (
                                  <Lock className="h-3 w-3 text-amber-600" />
                                ) : (
                                  <Unlock className="h-3 w-3" />
                                )}
                              </button>
                              {viewMode === 'section' && !entry.locked && (
                                <button
                                  type="button"
                                  title="Move block"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMovingBlockId(
                                      movingBlockId === entry.blockId ? null : entry.blockId
                                    );
                                  }}
                                  className="rounded p-1 text-slate-500 hover:bg-white/70 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  <Move className="h-3 w-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Remove block"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteBlock(entry.blockId);
                                }}
                                className="rounded p-1 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {/* Bottom metadata */}
                          <div className="mt-2 flex items-center justify-between gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <span className="truncate">
                              {viewMode === 'section'
                                ? fac?.code ?? fac?.name
                                : sec?.label}
                            </span>
                            <span className="shrink-0 rounded bg-white/75 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
                              {viewMode === 'room'
                                ? fac?.code
                                : entry.roomId === OWN_CLASSROOM_ID
                                ? 'Own Class'
                                : room?.name}
                            </span>
                          </div>

                          {entry.locked && (
                            <Lock className="no-print absolute right-1.5 bottom-1.5 h-2.5 w-2.5 text-amber-600 opacity-70 group-hover:opacity-0" />
                          )}
                        </div>
                      </td>
                    );
                  }

                  // Empty cell OR Clash cell with >1 overlapping entries
                  return (
                    <td
                      key={`${day}-${pIdx}`}
                      onDragOver={(e) => {
                        if (viewMode === 'section') e.preventDefault();
                      }}
                      onDrop={() => {
                        if (viewMode === 'section') handleDropOnCell(day, pIdx);
                      }}
                      onClick={() => {
                        if (movingBlockId && viewMode === 'section') {
                          handleDropOnCell(day, pIdx);
                        }
                      }}
                      className={`border-r border-slate-200 p-1.5 last:border-r-0 dark:border-slate-800 ${
                        movingBlockId && viewMode === 'section'
                          ? 'cursor-pointer hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30'
                          : ''
                      }`}
                    >
                      {cellEntries.length === 0 ? (
                        <div className="flex min-h-[76px] items-center justify-center rounded-xl border border-dashed border-slate-200/80 text-[11px] text-slate-300 dark:border-slate-800 dark:text-slate-600">
                          {movingBlockId && viewMode === 'section' ? 'Place here' : '—'}
                        </div>
                      ) : (
                        <div className="space-y-1 rounded-xl border-2 border-rose-500 bg-rose-50 p-1.5 dark:bg-rose-950/70">
                          <div className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                            Slot Clash ({cellEntries.length})
                          </div>
                          {cellEntries.map((entry) => {
                            const sub = subjectMap.get(entry.subjectId);
                            const sec = sectionMap.get(entry.sectionId);
                            const fac = facultyMap.get(entry.facultyId);
                            return (
                              <div
                                key={entry.id}
                                className="flex items-center justify-between rounded bg-white/90 px-1.5 py-1 text-[10px] font-medium text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                              >
                                <span className="truncate">
                                  {sub?.shortName} ({viewMode === 'section' ? fac?.code : sec?.label})
                                </span>
                                <button
                                  onClick={() => onDeleteBlock(entry.blockId)}
                                  className="ml-1 text-rose-600 hover:underline"
                                >
                                  ×
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      {/* Clash & Unplaced Diagnostics */}
      {(clashes.length > 0 || unplacedList.length > 0) && (
        <div className="no-print rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/70 dark:bg-rose-950/30">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-800 dark:text-rose-200">
            <AlertTriangle className="h-4 w-4" />
            Schedule Diagnostics ({clashes.length + unplacedList.length})
          </div>
          <ul className="mt-2.5 space-y-1.5 text-xs text-rose-700 dark:text-rose-300">
            {clashes.map((c) => (
              <li key={c.id} className="flex items-start gap-2">
                <span
                  className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                    c.severity === 'error' ? 'bg-rose-600' : 'bg-amber-500'
                  }`}
                />
                <span>{c.message}</span>
              </li>
            ))}
            {unplacedList.map((u, idx) => {
              const sec = sectionMap.get(u.sectionId)?.label ?? u.sectionId;
              const sub = subjectMap.get(u.subjectId)?.shortName ?? u.subjectId;
              return (
                <li key={`${u.allocationId}-${idx}`} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600" />
                  <span>
                    Unplaced: <strong>{sec}</strong> • {sub} ({u.span}h) — {u.reason}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <EmailFacultyModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        state={state}
        initialFacultyId={viewMode === 'faculty' ? activeFacultyId : undefined}
        googleAuth={googleAuth}
        googleClientId={googleClientId}
        onGoogleClientIdChange={onGoogleClientIdChange}
        onGoogleSignIn={onGoogleSignIn}
        onGoogleSignOut={onGoogleSignOut}
        googleSigningIn={googleSigningIn}
        googleAuthError={googleAuthError}
      />
    </div>
  );
};
