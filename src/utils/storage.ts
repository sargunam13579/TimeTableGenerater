import { EMPTY_STATE } from '../data/sampleData';
import { OWN_CLASSROOM_ID } from '../engine/solver';
import { AppState, TimetableEntry } from '../types/timetable';

const STORAGE_KEY = 'campusgrid_timetable_state_v2';
const THEME_KEY = 'campusgrid_theme_v1';

export function getStorageKey(userEmail?: string): string {
  const clean = userEmail?.trim().toLowerCase();
  return clean ? `${STORAGE_KEY}:${clean}` : STORAGE_KEY;
}

export function normalizeAppState(raw: unknown): AppState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as AppState & {
    settings: AppState['settings'] & { breakAfterPeriod?: number | null };
  };
  if (!parsed.settings || !Array.isArray(parsed.sections)) {
    return null;
  }
  const legacyBreak = parsed.settings.breakAfterPeriod;
  const normalizedBreaks = Array.isArray(parsed.settings.breakAfterPeriods)
    ? parsed.settings.breakAfterPeriods
    : typeof legacyBreak === 'number'
    ? [legacyBreak]
    : [];
  return {
    ...parsed,
    settings: {
      ...parsed.settings,
      collegeCode: parsed.settings.collegeCode ?? '',
      breakAfterPeriods: normalizedBreaks,
    },
  };
}

export function loadSavedState(userEmail?: string): AppState {
  try {
    const scopedKey = getStorageKey(userEmail);
    let raw = localStorage.getItem(scopedKey);
    // Read-only fallback to legacy unscoped key so existing local data is preserved on first login
    if (!raw && scopedKey !== STORAGE_KEY) {
      raw = localStorage.getItem(STORAGE_KEY);
    }
    if (!raw) return EMPTY_STATE;
    return normalizeAppState(JSON.parse(raw)) ?? EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

export function saveState(state: AppState, userEmail?: string): void {
  try {
    localStorage.setItem(getStorageKey(userEmail), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

function escapeCsv(val: string | number): string {
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTimetableCsv(
  state: AppState,
  filteredEntries: TimetableEntry[],
  filenamePrefix: string
): void {
  const secMap = new Map(state.sections.map((s) => [s.id, s]));
  const subMap = new Map(state.subjects.map((s) => [s.id, s]));
  const facMap = new Map(state.faculty.map((f) => [f.id, f]));
  const roomMap = new Map(state.rooms.map((r) => [r.id, r]));

  const headers = ['Day', ...state.settings.periods.map((p) => `${p.label} (${p.startTime}-${p.endTime})`)];
  const rows: string[][] = [headers];

  for (const day of state.settings.days) {
    const row: string[] = [day];
    for (const period of state.settings.periods) {
      const matches = filteredEntries.filter(
        (e) => e.day === day && e.periodIndex === period.index
      );
      if (matches.length === 0) {
        row.push('Free');
      } else {
        const cellText = matches
          .map((e) => {
            const sub = subMap.get(e.subjectId)?.shortName ?? e.subjectId;
            const fac = facMap.get(e.facultyId)?.code ?? e.facultyId;
            const room =
              e.roomId === OWN_CLASSROOM_ID
                ? 'Own Class'
                : roomMap.get(e.roomId)?.name ?? e.roomId;
            const sec = secMap.get(e.sectionId)?.label ?? e.sectionId;
            return `${sub} [${fac}] (${room}) - ${sec}`;
          })
          .join(' | ');
        row.push(cellText);
      }
    }
    rows.push(row);
  }

  const csvContent = rows.map((r) => r.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-timetable.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
