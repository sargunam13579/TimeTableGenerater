export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export type RoomType = 'lecture' | 'lab' | 'seminar';

export type SubjectType = 'theory' | 'lab' | 'elective' | 'integrated' | 'library';

export type SubjectColor =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'violet'
  | 'orange'
  | 'teal';

export interface PeriodSlot {
  index: number;
  label: string; // e.g. "P1"
  startTime: string; // e.g. "09:00"
  endTime: string; // e.g. "09:50"
}

export interface CollegeSettings {
  collegeCode: string;
  collegeName: string;
  days: DayOfWeek[];
  periods: PeriodSlot[];
  breakAfterPeriods: number[]; // 0-based indices after which short breaks occur
  lunchAfterPeriod: number | null; // 0-based index after which lunch break occurs
}

export interface ClassSection {
  id: string;
  department: string;
  year: number;
  section: string;
  label: string;
  studentCount: number;
  homeRoomId?: string;
}

export interface Faculty {
  id: string;
  name: string;
  code: string;
  email?: string;
  department: string;
  subjectIds?: string[];
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
  unavailableSlots: string[]; // Format: `${day}-${periodIndex}`
}

export interface Room {
  id: string;
  name: string;
  type?: RoomType;
  capacity?: number;
  building?: string;
}

export type SemesterOption =
  | '1st Sem'
  | '2nd Sem'
  | '3rd Sem'
  | '4th Sem'
  | '5th Sem'
  | '6th Sem'
  | '7th Sem'
  | '8th Sem';

export interface Subject {
  id: string;
  code: string;
  name: string;
  shortName: string;
  department?: string;
  credits?: number;
  semester?: SemesterOption | 'odd' | 'even';
  facultyIds?: string[];
  type: SubjectType;
  hoursPerWeek: number;
  consecutiveHours: number; // 1 for standard theory, 2-4 for continuous blocks
  continuousPeriods?: number | null; // null/undefined = None, 1..4 = continuous periods/day
  roomHoursPerWeek?: number;
  continuousRoomPeriods?: number | null;
  color: SubjectColor;
}

export interface CourseAllocation {
  id: string;
  sectionId: string;
  subjectId: string;
  facultyId: string;
  roomTypeRequired: RoomType;
  preferredRoomId?: string;
}

export interface TimetableEntry {
  id: string;
  blockId: string;
  allocationId: string;
  sectionId: string;
  subjectId: string;
  facultyId: string;
  roomId: string;
  day: DayOfWeek;
  periodIndex: number;
  span: number; // total periods in this block (1, 2, or 3)
  isBlockStart: boolean;
  locked?: boolean;
}

export type ClashType =
  | 'faculty_clash'
  | 'room_clash'
  | 'section_clash'
  | 'faculty_unavailable'
  | 'faculty_daily_limit'
  | 'faculty_weekly_limit'
  | 'room_capacity'
  | 'room_type_mismatch'
  | 'incomplete_allocation';

export interface ClashIssue {
  id: string;
  type: ClashType;
  severity: 'error' | 'warning';
  day?: DayOfWeek;
  periodIndex?: number;
  message: string;
  entryIds: string[];
}

export interface UnplacedTask {
  allocationId: string;
  sectionId: string;
  subjectId: string;
  facultyId: string;
  span: number;
  reason: string;
}

export interface GenerationResult {
  entries: TimetableEntry[];
  unplaced: UnplacedTask[];
  clashes: ClashIssue[];
  stats: {
    totalSlotsNeeded: number;
    placedSlots: number;
    fillRate: number;
    attemptsRun: number;
    durationMs: number;
  };
}

export interface AppState {
  settings: CollegeSettings;
  sections: ClassSection[];
  faculty: Faculty[];
  rooms: Room[];
  subjects: Subject[];
  allocations: CourseAllocation[];
  entries: TimetableEntry[];
  lastGeneratedAt?: string;
}
