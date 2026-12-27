import React from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  GraduationCap,
  Sparkles,
  Users,
} from 'lucide-react';
import { AppState, ClashIssue } from '../types/timetable';
import { NavTab } from './Sidebar';

interface OverviewDashboardProps {
  state: AppState;
  clashes: ClashIssue[];
  onGenerate: () => void;
  onNavigate: (tab: NavTab) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  state,
  clashes,
  onGenerate,
  onNavigate,
}) => {
  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
  const totalRequiredHours = state.allocations.reduce(
    (sum, alloc) => sum + (subjectMap.get(alloc.subjectId)?.hoursPerWeek ?? 0),
    0
  );
  const scheduledHours = state.entries.length;
  const fillPercent =
    totalRequiredHours > 0 ? Math.min(100, Math.round((scheduledHours / totalRequiredHours) * 100)) : 0;

  const errorClashes = clashes.filter((c) => c.severity === 'error');
  const totalSlotsPerWeek = state.settings.days.length * state.settings.periods.length;

  const facultyStats = state.faculty.map((f) => {
    const scheduled = state.entries.filter((e) => e.facultyId === f.id).length;
    const allocated = state.allocations
      .filter((a) => a.facultyId === f.id)
      .reduce((acc, a) => acc + (subjectMap.get(a.subjectId)?.hoursPerWeek ?? 0), 0);
    return { faculty: f, scheduled, allocated };
  });

  const roomStats = state.rooms.map((r) => {
    const used = state.entries.filter((e) => e.roomId === r.id).length;
    const pct = totalSlotsPerWeek > 0 ? Math.round((used / totalSlotsPerWeek) * 100) : 0;
    return { room: r, used, pct };
  });

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-600 to-violet-600 p-6 text-white shadow-sm sm:flex-row sm:items-center dark:border-indigo-900">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
            {state.settings.collegeCode
              ? `College Code: ${state.settings.collegeCode}`
              : 'Manual Academic Setup'}
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {state.settings.collegeName || 'College Timetable Generator'}
          </h1>
          <p className="mt-1 text-sm text-indigo-100">
            Configure batches, faculty availability, and lab blocks, then auto-generate a clash-free
            schedule.
          </p>
        </div>
        <div className="flex shrink-0 gap-2.5">
          <button
            onClick={() => {
              onGenerate();
              onNavigate('timetable');
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
          >
            <Sparkles className="h-4 w-4" />
            Auto-Generate Now
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          onClick={() => onNavigate('sections')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Sections</span>
            <GraduationCap className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {state.sections.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {state.allocations.length} course allocations
          </div>
        </button>

        <button
          onClick={() => onNavigate('faculty')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Faculty</span>
            <Users className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {state.faculty.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {totalRequiredHours} total weekly teaching hrs
          </div>
        </button>

        <button
          onClick={() => onNavigate('rooms')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Shared Rooms</span>
            <Building2 className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {state.rooms.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Labs, Library & Seminar Halls
          </div>
        </button>

        <button
          onClick={() => onNavigate('timetable')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Schedule Status</span>
            {errorClashes.length === 0 && scheduledHours > 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            )}
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {fillPercent}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {scheduledHours}/{totalRequiredHours} hrs • {clashes.length} issues
          </div>
        </button>
      </div>

      {/* Workload & Room Utilization */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Faculty Weekly Load
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Allocated vs. scheduled hours against weekly limit
          </p>
          <div className="mt-4 space-y-3">
            {facultyStats.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No faculty added yet. Add faculty members to track weekly workload.
              </div>
            ) : (
              facultyStats.map(({ faculty, scheduled, allocated }) => {
              const target = Math.max(faculty.maxHoursPerWeek, allocated, 1);
              const pct = Math.min(100, Math.round(((scheduled || allocated) / target) * 100));
              const over = allocated > faculty.maxHoursPerWeek;
              return (
                <div key={faculty.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {faculty.name}{' '}
                      <span className="text-slate-400">({faculty.code})</span>
                    </span>
                    <span
                      className={
                        over
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {scheduled} placed / {allocated} req (max {faculty.maxHoursPerWeek}h)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        over ? 'bg-rose-500' : 'bg-indigo-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Shared Room & Lab Utilization
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Shared slots occupied out of {totalSlotsPerWeek} weekly slots (regular classes use Own Classroom)
          </p>
          <div className="mt-4 space-y-3">
            {roomStats.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No rooms or labs added yet. Add classrooms and labs to track utilization.
              </div>
            ) : (
              roomStats.map(({ room, used, pct }) => (
              <div key={room.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {room.name}
                    {room.type ? (
                      <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {room.type}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {used}/{totalSlotsPerWeek} slots ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      room.type === 'lab' ? 'bg-cyan-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
