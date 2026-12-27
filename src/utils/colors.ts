import { SubjectColor } from '../types/timetable';

export const SUBJECT_COLOR_MAP: Record<
  SubjectColor,
  {
    bg: string;
    border: string;
    text: string;
    badge: string;
    dot: string;
  }
> = {
  indigo: {
    bg: 'bg-indigo-50/90 dark:bg-indigo-950/55',
    border: 'border-indigo-200 dark:border-indigo-800/80',
    text: 'text-indigo-950 dark:text-indigo-100',
    badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/80 dark:text-indigo-200',
    dot: 'bg-indigo-500',
  },
  emerald: {
    bg: 'bg-emerald-50/90 dark:bg-emerald-950/55',
    border: 'border-emerald-200 dark:border-emerald-800/80',
    text: 'text-emerald-950 dark:text-emerald-100',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/80 dark:text-emerald-200',
    dot: 'bg-emerald-500',
  },
  amber: {
    bg: 'bg-amber-50/90 dark:bg-amber-950/55',
    border: 'border-amber-200 dark:border-amber-800/80',
    text: 'text-amber-950 dark:text-amber-100',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/80 dark:text-amber-200',
    dot: 'bg-amber-500',
  },
  rose: {
    bg: 'bg-rose-50/90 dark:bg-rose-950/55',
    border: 'border-rose-200 dark:border-rose-800/80',
    text: 'text-rose-950 dark:text-rose-100',
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/80 dark:text-rose-200',
    dot: 'bg-rose-500',
  },
  cyan: {
    bg: 'bg-cyan-50/90 dark:bg-cyan-950/55',
    border: 'border-cyan-200 dark:border-cyan-800/80',
    text: 'text-cyan-950 dark:text-cyan-100',
    badge: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/80 dark:text-cyan-200',
    dot: 'bg-cyan-500',
  },
  violet: {
    bg: 'bg-violet-50/90 dark:bg-violet-950/55',
    border: 'border-violet-200 dark:border-violet-800/80',
    text: 'text-violet-950 dark:text-violet-100',
    badge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/80 dark:text-violet-200',
    dot: 'bg-violet-500',
  },
  orange: {
    bg: 'bg-orange-50/90 dark:bg-orange-950/55',
    border: 'border-orange-200 dark:border-orange-800/80',
    text: 'text-orange-950 dark:text-orange-100',
    badge: 'bg-orange-100 text-orange-800 dark:bg-orange-900/80 dark:text-orange-200',
    dot: 'bg-orange-500',
  },
  teal: {
    bg: 'bg-teal-50/90 dark:bg-teal-950/55',
    border: 'border-teal-200 dark:border-teal-800/80',
    text: 'text-teal-950 dark:text-teal-100',
    badge: 'bg-teal-100 text-teal-800 dark:bg-teal-900/80 dark:text-teal-200',
    dot: 'bg-teal-500',
  },
};

export const COLOR_OPTIONS: SubjectColor[] = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'cyan',
  'violet',
  'orange',
  'teal',
];
