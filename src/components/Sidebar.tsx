import React from 'react';
import {
  BookOpen,
  Building2,
  CalendarDays,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Link2,
  Moon,
  RotateCcw,
  Sun,
  Users,
} from 'lucide-react';

export type NavTab =
  | 'timetable'
  | 'overview'
  | 'sections'
  | 'faculty'
  | 'subjects'
  | 'rooms'
  | 'allocations'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  clashCount: number;
  counts: {
    sections: number;
    faculty: number;
    subjects: number;
    rooms: number;
    allocations: number;
  };
  onClearAll: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'timetable', label: 'Timetable Studio', icon: CalendarDays },
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'sections', label: 'Department & Sections', icon: GraduationCap },
  { id: 'faculty', label: 'Faculty', icon: Users },
  { id: 'subjects', label: 'Subjects & Labs', icon: BookOpen },
  { id: 'rooms', label: 'Rooms & Labs', icon: Building2 },
  { id: 'allocations', label: 'Course Allocations', icon: Link2 },
  { id: 'settings', label: 'College Timing', icon: Clock },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  clashCount,
  counts,
  onClearAll,
}) => {
  const [confirmClear, setConfirmClear] = React.useState(false);

  const getBadge = (id: NavTab): string | number | null => {
    if (id === 'timetable' && clashCount > 0) return clashCount;
    if (id === 'sections') return counts.sections;
    if (id === 'faculty') return counts.faculty;
    if (id === 'subjects') return counts.subjects;
    if (id === 'rooms') return counts.rooms;
    if (id === 'allocations') return counts.allocations;
    return null;
  };

  return (
    <aside className="no-print flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/30">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              TimeTableGenerater
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Timetable Studio
            </div>
          </div>
        </div>
        <button
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Workspace
        </div>
        {NAV_ITEMS.slice(0, 2).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const badge = getBadge(item.id);
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {badge !== null && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-900/60 dark:text-rose-200">
                  {badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="px-2 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Academic Setup
        </div>
        {NAV_ITEMS.slice(2).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const badge = getBadge(item.id);
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {badge !== null && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Data Utilities */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {confirmClear ? (
          <div className="space-y-1.5">
            <div className="text-center text-[11px] font-medium text-rose-600 dark:text-rose-400">
              Clear all entered data?
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="rounded-lg bg-rose-600 px-2 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Yes, Clear
              </button>
              <button
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirmClear(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear All Data
          </button>
        )}
      </div>
    </aside>
  );
};
