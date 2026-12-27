import {
  AppState,
  ClashIssue,
  CollegeSettings,
  CourseAllocation,
  DayOfWeek,
  Faculty,
  GenerationResult,
  Room,
  ClassSection,
  Subject,
  TimetableEntry,
  UnplacedTask,
} from '../types/timetable';

export const OWN_CLASSROOM_ID = '__own_classroom__';

const OWN_CLASSROOM: Room = {
  id: OWN_CLASSROOM_ID,
  name: 'Own Classroom',
};

export function makeSlotKey(day: DayOfWeek, periodIndex: number): string {
  return `${day}-${periodIndex}`;
}

export interface SubjectPeriodSplit {
  classHours: number;
  classContinuous: number | null;
  roomHours: number;
  roomContinuous: number | null;
}

export function getSubjectPeriodSplit(subject: Subject): SubjectPeriodSplit {
  if (subject.type === 'lab') {
    const roomHours = subject.roomHoursPerWeek ?? subject.hoursPerWeek;
    const roomContinuous =
      subject.continuousRoomPeriods !== undefined
        ? subject.continuousRoomPeriods
        : subject.continuousPeriods !== undefined
        ? subject.continuousPeriods
        : subject.consecutiveHours > 1
        ? subject.consecutiveHours
        : null;
    return {
      classHours: 0,
      classContinuous: null,
      roomHours,
      roomContinuous,
    };
  }

  if (subject.type === 'integrated') {
    if (subject.roomHoursPerWeek !== undefined) {
      const roomHours = Math.max(0, subject.roomHoursPerWeek);
      const classHours = Math.max(0, subject.hoursPerWeek - roomHours);
      return {
        classHours,
        classContinuous: subject.continuousPeriods ?? null,
        roomHours,
        roomContinuous: subject.continuousRoomPeriods ?? null,
      };
    }
    const legacyClassCont =
      subject.continuousPeriods ??
      (subject.consecutiveHours > 1 ? subject.consecutiveHours : null);
    return {
      classHours: subject.hoursPerWeek,
      classContinuous: legacyClassCont,
      roomHours: 0,
      roomContinuous: null,
    };
  }

  const classContinuous =
    subject.continuousPeriods !== undefined
      ? subject.continuousPeriods
      : subject.consecutiveHours > 1
      ? subject.consecutiveHours
      : null;
  return {
    classHours: subject.hoursPerWeek,
    classContinuous,
    roomHours: 0,
    roomContinuous: null,
  };
}

interface SchedulingTask {
  allocation: CourseAllocation;
  section: ClassSection;
  subject: Subject;
  faculty: Faculty;
  span: number;
  taskIndex: number;
  requiresRoom: boolean;
}

interface PlacementCandidate {
  day: DayOfWeek;
  startPeriod: number;
  room: Room;
  score: number;
}

function crossesBreakOrLunch(
  settings: CollegeSettings,
  startPeriod: number,
  span: number,
  strictShortBreak = true
): boolean {
  if (span <= 1) return false;
  const endPeriod = startPeriod + span - 1;
  if (
    settings.lunchAfterPeriod !== null &&
    startPeriod <= settings.lunchAfterPeriod &&
    endPeriod > settings.lunchAfterPeriod
  ) {
    return true;
  }
  if (strictShortBreak) {
    for (const brk of settings.breakAfterPeriods ?? []) {
      if (startPeriod <= brk && endPeriod > brk) {
        return true;
      }
    }
  }
  return false;
}

function getRequiredRoomType(allocation: CourseAllocation, subject: Subject) {
  if (subject.type === 'lab') return 'lab';
  return allocation.roomTypeRequired || 'lecture';
}

function isRoomEligible(
  room: Room,
  allocation: CourseAllocation,
  subject: Subject,
  section: ClassSection
): boolean {
  const requiredType = getRequiredRoomType(allocation, subject);
  if (room.type !== undefined) {
    if (requiredType === 'lab' && room.type !== 'lab') return false;
    if (requiredType === 'seminar' && room.type === 'lab') return false;
    if (requiredType === 'lecture' && room.type === 'lab') return false;
  }
  if (
    room.capacity !== undefined &&
    room.capacity > 0 &&
    section.studentCount > 0 &&
    room.capacity < section.studentCount
  ) {
    return false;
  }
  return true;
}

function buildTasks(state: AppState, existingLocked: TimetableEntry[]): SchedulingTask[] {
  const sectionMap = new Map(state.sections.map((s) => [s.id, s]));
  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
  const facultyMap = new Map(state.faculty.map((f) => [f.id, f]));

  // Count how many classroom vs room hours per allocation are already covered by locked entries
  const lockedClassHoursByAlloc = new Map<string, number>();
  const lockedRoomHoursByAlloc = new Map<string, number>();
  for (const entry of existingLocked) {
    if (entry.roomId === OWN_CLASSROOM_ID) {
      lockedClassHoursByAlloc.set(
        entry.allocationId,
        (lockedClassHoursByAlloc.get(entry.allocationId) ?? 0) + 1
      );
    } else {
      lockedRoomHoursByAlloc.set(
        entry.allocationId,
        (lockedRoomHoursByAlloc.get(entry.allocationId) ?? 0) + 1
      );
    }
  }

  const pushBlocks = (
    tasks: SchedulingTask[],
    allocation: CourseAllocation,
    section: ClassSection,
    subject: Subject,
    faculty: Faculty,
    remainingHours: number,
    requestedSpan: number,
    requiresRoom: boolean,
    idxRef: { value: number }
  ) => {
    let remaining = Math.max(0, remainingHours);
    const blockSpan = Math.max(1, Math.min(requestedSpan, state.settings.periods.length));
    while (remaining > 0) {
      const span = remaining >= blockSpan ? blockSpan : 1;
      tasks.push({
        allocation,
        section,
        subject,
        faculty,
        span,
        taskIndex: idxRef.value++,
        requiresRoom,
      });
      remaining -= span;
    }
  };

  const tasks: SchedulingTask[] = [];
  for (const allocation of state.allocations) {
    const section = sectionMap.get(allocation.sectionId);
    const subject = subjectMap.get(allocation.subjectId);
    const faculty = facultyMap.get(allocation.facultyId);
    if (!section || !subject || !faculty) continue;

    const split = getSubjectPeriodSplit(subject);
    const isLegacyIntegratedWithRoom =
      subject.type === 'integrated' &&
      subject.roomHoursPerWeek === undefined &&
      Boolean(allocation.preferredRoomId);

    const lockedClass = lockedClassHoursByAlloc.get(allocation.id) ?? 0;
    const lockedRoom = lockedRoomHoursByAlloc.get(allocation.id) ?? 0;
    const idxRef = { value: 0 };

    if (isLegacyIntegratedWithRoom) {
      const span = split.classContinuous ?? subject.consecutiveHours ?? 1;
      pushBlocks(
        tasks,
        allocation,
        section,
        subject,
        faculty,
        split.classHours - lockedRoom,
        span,
        true,
        idxRef
      );
    } else {
      if (split.roomHours > 0) {
        pushBlocks(
          tasks,
          allocation,
          section,
          subject,
          faculty,
          split.roomHours - lockedRoom,
          split.roomContinuous ?? 1,
          true,
          idxRef
        );
      }
      if (split.classHours > 0) {
        pushBlocks(
          tasks,
          allocation,
          section,
          subject,
          faculty,
          split.classHours - lockedClass,
          split.classContinuous ?? 1,
          false,
          idxRef
        );
      }
    }
  }

  return tasks;
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getEligibleRoomsForTask(task: SchedulingTask, rooms: Room[]): Room[] {
  const hasTypedLegacyRooms = rooms.some((r) => r.type !== undefined);

  if (!hasTypedLegacyRooms) {
    if (task.requiresRoom) {
      if (rooms.length === 0) return [];
      if (task.allocation.preferredRoomId) {
        const pref = rooms.find((r) => r.id === task.allocation.preferredRoomId);
        if (pref) {
          return [pref, ...rooms.filter((r) => r.id !== pref.id)];
        }
      }
      return rooms;
    }

    return [OWN_CLASSROOM];
  }

  const eligible = rooms.filter((r) =>
    isRoomEligible(r, task.allocation, task.subject, task.section)
  );
  if (task.allocation.preferredRoomId) {
    const pref = eligible.find((r) => r.id === task.allocation.preferredRoomId);
    if (pref) {
      return [pref, ...eligible.filter((r) => r.id !== pref.id)];
    }
  }
  return eligible;
}

class ScheduleBoard {
  entries: TimetableEntry[] = [];
  sectionOccupied = new Set<string>(); // `${sectionId}|${day}|${p}`
  facultyOccupied = new Set<string>(); // `${facultyId}|${day}|${p}`
  roomOccupied = new Set<string>(); // `${roomId}|${day}|${p}`
  facultyDayHours = new Map<string, number>(); // `${facultyId}|${day}`
  facultyTotalHours = new Map<string, number>(); // `${facultyId}`
  sectionSubjectDayCount = new Map<string, number>(); // `${sectionId}|${subjectId}|${day}`

  constructor(initialEntries: TimetableEntry[] = []) {
    for (const entry of initialEntries) {
      this.addEntry(entry);
    }
  }

  addEntry(entry: TimetableEntry) {
    this.entries.push(entry);
    this.sectionOccupied.add(`${entry.sectionId}|${entry.day}|${entry.periodIndex}`);
    this.facultyOccupied.add(`${entry.facultyId}|${entry.day}|${entry.periodIndex}`);
    if (entry.roomId !== OWN_CLASSROOM_ID) {
      this.roomOccupied.add(`${entry.roomId}|${entry.day}|${entry.periodIndex}`);
    }

    const fDayKey = `${entry.facultyId}|${entry.day}`;
    this.facultyDayHours.set(fDayKey, (this.facultyDayHours.get(fDayKey) ?? 0) + 1);
    this.facultyTotalHours.set(
      entry.facultyId,
      (this.facultyTotalHours.get(entry.facultyId) ?? 0) + 1
    );

    const ssKey = `${entry.sectionId}|${entry.subjectId}|${entry.day}`;
    this.sectionSubjectDayCount.set(ssKey, (this.sectionSubjectDayCount.get(ssKey) ?? 0) + 1);
  }

  removeBlock(blockId: string): TimetableEntry[] {
    const removed: TimetableEntry[] = [];
    const remaining: TimetableEntry[] = [];
    for (const e of this.entries) {
      if (e.blockId === blockId) {
        removed.push(e);
      } else {
        remaining.push(e);
      }
    }
    if (removed.length === 0) return [];
    this.entries = remaining;

    for (const entry of removed) {
      this.sectionOccupied.delete(`${entry.sectionId}|${entry.day}|${entry.periodIndex}`);
      this.facultyOccupied.delete(`${entry.facultyId}|${entry.day}|${entry.periodIndex}`);
      if (entry.roomId !== OWN_CLASSROOM_ID) {
        this.roomOccupied.delete(`${entry.roomId}|${entry.day}|${entry.periodIndex}`);
      }

      const fDayKey = `${entry.facultyId}|${entry.day}`;
      const prevDay = this.facultyDayHours.get(fDayKey) ?? 0;
      if (prevDay <= 1) this.facultyDayHours.delete(fDayKey);
      else this.facultyDayHours.set(fDayKey, prevDay - 1);

      const prevTotal = this.facultyTotalHours.get(entry.facultyId) ?? 0;
      if (prevTotal <= 1) this.facultyTotalHours.delete(entry.facultyId);
      else this.facultyTotalHours.set(entry.facultyId, prevTotal - 1);

      const ssKey = `${entry.sectionId}|${entry.subjectId}|${entry.day}`;
      const prevSS = this.sectionSubjectDayCount.get(ssKey) ?? 0;
      if (prevSS <= 1) this.sectionSubjectDayCount.delete(ssKey);
      else this.sectionSubjectDayCount.set(ssKey, prevSS - 1);
    }

    return removed;
  }

  canPlaceSlot(
    task: SchedulingTask,
    day: DayOfWeek,
    startPeriod: number,
    settings: CollegeSettings,
    strictShortBreak = true
  ): boolean {
    const { span, section, faculty } = task;
    if (startPeriod < 0 || startPeriod + span > settings.periods.length) return false;
    if (crossesBreakOrLunch(settings, startPeriod, span, strictShortBreak)) return false;

    const currentDayHours = this.facultyDayHours.get(`${faculty.id}|${day}`) ?? 0;
    if (currentDayHours + span > faculty.maxHoursPerDay) return false;

    const currentWeeklyHours = this.facultyTotalHours.get(faculty.id) ?? 0;
    if (currentWeeklyHours + span > faculty.maxHoursPerWeek) return false;

    for (let offset = 0; offset < span; offset++) {
      const p = startPeriod + offset;
      if (faculty.unavailableSlots.includes(makeSlotKey(day, p))) return false;
      if (this.sectionOccupied.has(`${section.id}|${day}|${p}`)) return false;
      if (this.facultyOccupied.has(`${faculty.id}|${day}|${p}`)) return false;
    }
    return true;
  }

  isRoomFree(roomId: string, day: DayOfWeek, startPeriod: number, span: number): boolean {
    if (roomId === OWN_CLASSROOM_ID) return true;
    for (let offset = 0; offset < span; offset++) {
      if (this.roomOccupied.has(`${roomId}|${day}|${startPeriod + offset}`)) return false;
    }
    return true;
  }

  canPlace(
    task: SchedulingTask,
    day: DayOfWeek,
    startPeriod: number,
    room: Room,
    settings: CollegeSettings,
    strictShortBreak = true
  ): boolean {
    if (
      room.id !== OWN_CLASSROOM_ID &&
      !isRoomEligible(room, task.allocation, task.subject, task.section)
    ) {
      return false;
    }
    if (!this.canPlaceSlot(task, day, startPeriod, settings, strictShortBreak)) return false;
    return this.isRoomFree(room.id, day, startPeriod, task.span);
  }

  scoreCandidate(
    task: SchedulingTask,
    day: DayOfWeek,
    startPeriod: number,
    room: Room,
    settings: CollegeSettings,
    rng: () => number
  ): number {
    let score = 100;
    const { allocation, section, subject, faculty, span } = task;

    // Strongly prefer spreading same subject across different days
    const sameSubjectToday =
      this.sectionSubjectDayCount.get(`${section.id}|${subject.id}|${day}`) ?? 0;
    if (sameSubjectToday > 0) {
      score -= 250 * sameSubjectToday;
    }

    // Strongly prefer explicitly chosen preferred room
    if (allocation.preferredRoomId && room.id === allocation.preferredRoomId) {
      score += 500;
    } else if (subject.type !== 'lab' && section.homeRoomId && room.id === section.homeRoomId) {
      score += 20;
    }

    // Tight capacity fit avoids wasting huge halls on small batches
    if (room.capacity !== undefined && room.capacity > 0) {
      const excessCapacity = room.capacity - section.studentCount;
      score -= Math.min(10, Math.floor(excessCapacity / 20));
    }

    // Slightly prefer morning periods for theory, afternoon or structured blocks for room/lab blocks
    if (task.requiresRoom && task.span > 1) {
      if (settings.lunchAfterPeriod !== null && startPeriod > settings.lunchAfterPeriod) {
        score += 12;
      }
    } else {
      score += Math.max(0, 8 - startPeriod);
    }

    // Avoid faculty fatigue (prefer balancing faculty daily load)
    const fDayHours = this.facultyDayHours.get(`${faculty.id}|${day}`) ?? 0;
    score -= fDayHours * 4;

    // Avoid consecutive identical faculty classes > 2 hours in a row when theory
    if (span === 1) {
      const prevBusy = this.facultyOccupied.has(`${faculty.id}|${day}|${startPeriod - 1}`);
      const nextBusy = this.facultyOccupied.has(`${faculty.id}|${day}|${startPeriod + 1}`);
      if (prevBusy && nextBusy) score -= 12;
    }

    // Small deterministic jitter for multi-attempt search diversity
    score += rng() * 6;
    return score;
  }

  placeTask(task: SchedulingTask, day: DayOfWeek, startPeriod: number, room: Room) {
    const blockId = `blk-${task.allocation.id}-${task.taskIndex}-${day}-${startPeriod}`;
    for (let offset = 0; offset < task.span; offset++) {
      const p = startPeriod + offset;
      this.addEntry({
        id: `${blockId}-p${p}`,
        blockId,
        allocationId: task.allocation.id,
        sectionId: task.section.id,
        subjectId: task.subject.id,
        facultyId: task.faculty.id,
        roomId: room.id,
        day,
        periodIndex: p,
        span: task.span,
        isBlockStart: offset === 0,
        locked: false,
      });
    }
  }
}

function findBestCandidate(
  board: ScheduleBoard,
  task: SchedulingTask,
  settings: CollegeSettings,
  rooms: Room[],
  rng: () => number,
  strictShortBreak = true
): PlacementCandidate | null {
  const eligibleRooms = getEligibleRoomsForTask(task, rooms);
  if (eligibleRooms.length === 0) return null;

  let best: PlacementCandidate | null = null;
  for (const day of settings.days) {
    for (let p = 0; p <= settings.periods.length - task.span; p++) {
      if (!board.canPlaceSlot(task, day, p, settings, strictShortBreak)) continue;
      for (const room of eligibleRooms) {
        if (!board.isRoomFree(room.id, day, p, task.span)) continue;
        const score = board.scoreCandidate(task, day, p, room, settings, rng);
        if (!best || score > best.score) {
          best = { day, startPeriod: p, room, score };
        }
      }
    }
  }
  return best;
}

function diagnoseUnplacedReason(
  board: ScheduleBoard,
  task: SchedulingTask,
  settings: CollegeSettings,
  rooms: Room[]
): string {
  const eligibleRooms = getEligibleRoomsForTask(task, rooms);
  if (eligibleRooms.length === 0) {
    if (task.requiresRoom && rooms.length === 0) {
      return `${task.subject.type === 'integrated' ? 'Integrated' : 'Practical'} subject ${task.subject.shortName} requires a room/lab. Add a room in Rooms & Labs first.`;
    }
    const reqType = getRequiredRoomType(task.allocation, task.subject);
    return `No eligible ${reqType} room with capacity >= ${task.section.studentCount} available.`;
  }

  const fWeekly = board.facultyTotalHours.get(task.faculty.id) ?? 0;
  if (fWeekly + task.span > task.faculty.maxHoursPerWeek) {
    return `${task.faculty.name} reached weekly max limit (${task.faculty.maxHoursPerWeek} hrs).`;
  }

  let validSlotCount = 0;
  for (let p = 0; p <= settings.periods.length - task.span; p++) {
    if (!crossesBreakOrLunch(settings, p, task.span, false)) {
      validSlotCount++;
    }
  }
  if (validSlotCount === 0) {
    return `No contiguous ${task.span}-period block fits without crossing lunch break.`;
  }

  return `Could not find a clash-free ${task.span}-period slot for ${task.section.label}, ${task.faculty.name}, and ${eligibleRooms.length} room(s).`;
}

export function generateTimetable(
  state: AppState,
  options?: { preserveLocked?: boolean; maxAttempts?: number }
): GenerationResult {
  const startTime = performance.now();
  const preserveLocked = options?.preserveLocked ?? true;
  const maxAttempts = options?.maxAttempts ?? 14;

  const lockedEntries = preserveLocked ? state.entries.filter((e) => e.locked) : [];
  const baseTasks = buildTasks(state, lockedEntries);
  const totalSlotsNeeded =
    lockedEntries.length + baseTasks.reduce((acc, t) => acc + t.span, 0);

  // Precompute faculty total requested load for MRV sorting
  const facultyLoad = new Map<string, number>();
  const sectionLoad = new Map<string, number>();
  for (const t of baseTasks) {
    facultyLoad.set(t.faculty.id, (facultyLoad.get(t.faculty.id) ?? 0) + t.span);
    sectionLoad.set(t.section.id, (sectionLoad.get(t.section.id) ?? 0) + t.span);
  }

  let bestBoard: ScheduleBoard | null = null;
  let bestUnplaced: UnplacedTask[] = [];
  let bestScore = -Infinity;
  let attemptsRun = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    attemptsRun++;
    const rng = createSeededRandom(1337 + attempt * 7919);
    const board = new ScheduleBoard(lockedEntries);

    const orderedTasks = [...baseTasks].sort((a, b) => {
      // 1. Larger consecutive blocks (labs) first
      if (b.span !== a.span) return b.span - a.span;
      // 2. More faculty unavailable slots first
      const unavailDiff = b.faculty.unavailableSlots.length - a.faculty.unavailableSlots.length;
      if (unavailDiff !== 0) return unavailDiff;
      // 3. Higher faculty load first
      const fDiff = (facultyLoad.get(b.faculty.id) ?? 0) - (facultyLoad.get(a.faculty.id) ?? 0);
      if (fDiff !== 0) return fDiff;
      // 4. Higher section load first
      const sDiff = (sectionLoad.get(b.section.id) ?? 0) - (sectionLoad.get(a.section.id) ?? 0);
      if (sDiff !== 0) return sDiff;
      return rng() - 0.5;
    });

    const unplacedTasks: SchedulingTask[] = [];
    let attemptSoftScore = 0;

    for (const task of orderedTasks) {
      let candidate = findBestCandidate(board, task, state.settings, state.rooms, rng, true);
      if (!candidate && task.span > 1) {
        // Fallback: allow spanning short break (still never lunch break) if strictly needed
        candidate = findBestCandidate(board, task, state.settings, state.rooms, rng, false);
      }

      if (candidate) {
        board.placeTask(task, candidate.day, candidate.startPeriod, candidate.room);
        attemptSoftScore += candidate.score;
      } else {
        unplacedTasks.push(task);
      }
    }

    // 1-step relocation repair for any unplaced tasks
    const stillUnplaced: SchedulingTask[] = [];
    for (const task of unplacedTasks) {
      let repaired = false;

      // Try displacing one unlocked single/matching block in the same section or faculty
      const candidateBlocks = Array.from(
        new Set(
          board.entries
            .filter(
              (e) =>
                !e.locked &&
                (e.sectionId === task.section.id || e.facultyId === task.faculty.id)
            )
            .map((e) => e.blockId)
        )
      );

      for (const blkId of candidateBlocks) {
        const removed = board.removeBlock(blkId);
        if (removed.length === 0) continue;

        const firstRemoved = removed[0];
        const displacedAlloc = state.allocations.find((a) => a.id === firstRemoved.allocationId);
        const displacedSection = state.sections.find((s) => s.id === firstRemoved.sectionId);
        const displacedSubject = state.subjects.find((s) => s.id === firstRemoved.subjectId);
        const displacedFaculty = state.faculty.find((f) => f.id === firstRemoved.facultyId);

        const slotForTask = findBestCandidate(board, task, state.settings, state.rooms, rng, true);

        if (
          slotForTask &&
          displacedAlloc &&
          displacedSection &&
          displacedSubject &&
          displacedFaculty
        ) {
          board.placeTask(task, slotForTask.day, slotForTask.startPeriod, slotForTask.room);
          const displacedTask: SchedulingTask = {
            allocation: displacedAlloc,
            section: displacedSection,
            subject: displacedSubject,
            faculty: displacedFaculty,
            span: removed.length,
            taskIndex: Math.floor(rng() * 10000),
            requiresRoom: firstRemoved.roomId !== OWN_CLASSROOM_ID,
          };
          const slotForDisplaced = findBestCandidate(
            board,
            displacedTask,
            state.settings,
            state.rooms,
            rng,
            true
          );

          if (slotForDisplaced) {
            board.placeTask(
              displacedTask,
              slotForDisplaced.day,
              slotForDisplaced.startPeriod,
              slotForDisplaced.room
            );
            repaired = true;
            break;
          }
          // Rollback task placement before restoring removed block
          board.removeBlock(
            `blk-${task.allocation.id}-${task.taskIndex}-${slotForTask.day}-${slotForTask.startPeriod}`
          );
        }

        // Restore original removed block
        for (const e of removed) {
          board.addEntry(e);
        }
      }

      if (!repaired) {
        stillUnplaced.push(task);
      }
    }

    const totalScore =
      (baseTasks.length - stillUnplaced.length) * 10000 + attemptSoftScore;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestBoard = board;
      bestUnplaced = stillUnplaced.map((t) => ({
        allocationId: t.allocation.id,
        sectionId: t.section.id,
        subjectId: t.subject.id,
        facultyId: t.faculty.id,
        span: t.span,
        reason: diagnoseUnplacedReason(board, t, state.settings, state.rooms),
      }));
    }

    if (stillUnplaced.length === 0 && attempt >= 2) {
      // Early stop once we've explored clash-free variants
      break;
    }
  }

  // Day-spread swap pass once on the winning board
  if (bestBoard) {
    const facultyMap = new Map(state.faculty.map((f) => [f.id, f]));
    const roomMap = new Map(state.rooms.map((r) => [r.id, r]));
    roomMap.set(OWN_CLASSROOM_ID, OWN_CLASSROOM);
    const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
    const sectionMap = new Map(state.sections.map((s) => [s.id, s]));
    const allocMap = new Map(state.allocations.map((a) => [a.id, a]));
    let swapSeq = 10000;

    for (const sec of state.sections) {
      for (let pass = 0; pass < 3; pass++) {
        let improved = false;
        const secSingles = bestBoard.entries.filter(
          (e) => e.sectionId === sec.id && e.span === 1 && !e.locked
        );

        for (const entryA of secSingles) {
          const countAOnDayA =
            bestBoard.sectionSubjectDayCount.get(
              `${sec.id}|${entryA.subjectId}|${entryA.day}`
            ) ?? 0;
          if (countAOnDayA <= 1) continue;

          for (const entryB of secSingles) {
            if (entryB.day === entryA.day || entryB.subjectId === entryA.subjectId) continue;
            const countAOnDayB =
              bestBoard.sectionSubjectDayCount.get(
                `${sec.id}|${entryA.subjectId}|${entryB.day}`
              ) ?? 0;
            const countBOnDayA =
              bestBoard.sectionSubjectDayCount.get(
                `${sec.id}|${entryB.subjectId}|${entryA.day}`
              ) ?? 0;
            if (countAOnDayB > 0 || countBOnDayA > 0) continue;

            const facA = facultyMap.get(entryA.facultyId);
            const facB = facultyMap.get(entryB.facultyId);
            const roomA = roomMap.get(entryA.roomId);
            const roomB = roomMap.get(entryB.roomId);
            const subA = subjectMap.get(entryA.subjectId);
            const subB = subjectMap.get(entryB.subjectId);
            const allocA = allocMap.get(entryA.allocationId);
            const allocB = allocMap.get(entryB.allocationId);
            const secObj = sectionMap.get(sec.id);
            if (!facA || !facB || !roomA || !roomB || !subA || !subB || !allocA || !allocB || !secObj) {
              continue;
            }

            const remA = bestBoard.removeBlock(entryA.blockId);
            const remB = bestBoard.removeBlock(entryB.blockId);
            const taskA: SchedulingTask = {
              allocation: allocA,
              section: secObj,
              subject: subA,
              faculty: facA,
              span: 1,
              taskIndex: ++swapSeq,
              requiresRoom: entryA.roomId !== OWN_CLASSROOM_ID,
            };
            const taskB: SchedulingTask = {
              allocation: allocB,
              section: secObj,
              subject: subB,
              faculty: facB,
              span: 1,
              taskIndex: ++swapSeq,
              requiresRoom: entryB.roomId !== OWN_CLASSROOM_ID,
            };

            const targetRoomForA = bestBoard.canPlace(
              taskA,
              entryB.day,
              entryB.periodIndex,
              roomB,
              state.settings,
              true
            )
              ? roomB
              : bestBoard.canPlace(
                  taskA,
                  entryB.day,
                  entryB.periodIndex,
                  roomA,
                  state.settings,
                  true
                )
              ? roomA
              : null;

            if (targetRoomForA) {
              bestBoard.placeTask(taskA, entryB.day, entryB.periodIndex, targetRoomForA);
              const targetRoomForB = bestBoard.canPlace(
                taskB,
                entryA.day,
                entryA.periodIndex,
                roomA,
                state.settings,
                true
              )
                ? roomA
                : bestBoard.canPlace(
                    taskB,
                    entryA.day,
                    entryA.periodIndex,
                    roomB,
                    state.settings,
                    true
                  )
                ? roomB
                : null;

              if (targetRoomForB) {
                bestBoard.placeTask(taskB, entryA.day, entryA.periodIndex, targetRoomForB);
                improved = true;
                break;
              }
              bestBoard.removeBlock(
                `blk-${taskA.allocation.id}-${taskA.taskIndex}-${entryB.day}-${entryB.periodIndex}`
              );
            }

            for (const e of remA) bestBoard.addEntry(e);
            for (const e of remB) bestBoard.addEntry(e);
          }
          if (improved) break;
        }
        if (!improved) break;
      }
    }
  }

  const finalEntries = bestBoard ? bestBoard.entries : lockedEntries;
  const clashes = detectClashes({ ...state, entries: finalEntries });
  const durationMs = Math.round((performance.now() - startTime) * 10) / 10;

  return {
    entries: finalEntries,
    unplaced: bestUnplaced,
    clashes,
    stats: {
      totalSlotsNeeded,
      placedSlots: finalEntries.length,
      fillRate:
        totalSlotsNeeded > 0
          ? Math.round((finalEntries.length / totalSlotsNeeded) * 100)
          : 100,
      attemptsRun,
      durationMs,
    },
  };
}

export function detectClashes(state: AppState): ClashIssue[] {
  const issues: ClashIssue[] = [];
  const sectionMap = new Map(state.sections.map((s) => [s.id, s]));
  const facultyMap = new Map(state.faculty.map((f) => [f.id, f]));
  const roomMap = new Map(state.rooms.map((r) => [r.id, r]));
  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
  const allocMap = new Map(state.allocations.map((a) => [a.id, a]));

  // 1. Slot-level simultaneous conflicts (Faculty, Room, Section)
  const byFacultySlot = new Map<string, TimetableEntry[]>();
  const byRoomSlot = new Map<string, TimetableEntry[]>();
  const bySectionSlot = new Map<string, TimetableEntry[]>();
  const byFacultyDay = new Map<string, TimetableEntry[]>();
  const byFacultyWeek = new Map<string, TimetableEntry[]>();

  for (const entry of state.entries) {
    const slotTag = `${entry.day}|${entry.periodIndex}`;
    const fKey = `${entry.facultyId}|${slotTag}`;
    const rKey = `${entry.roomId}|${slotTag}`;
    const sKey = `${entry.sectionId}|${slotTag}`;
    const fdKey = `${entry.facultyId}|${entry.day}`;

    byFacultySlot.set(fKey, [...(byFacultySlot.get(fKey) ?? []), entry]);
    if (entry.roomId !== OWN_CLASSROOM_ID) {
      byRoomSlot.set(rKey, [...(byRoomSlot.get(rKey) ?? []), entry]);
    }
    bySectionSlot.set(sKey, [...(bySectionSlot.get(sKey) ?? []), entry]);
    byFacultyDay.set(fdKey, [...(byFacultyDay.get(fdKey) ?? []), entry]);
    byFacultyWeek.set(entry.facultyId, [...(byFacultyWeek.get(entry.facultyId) ?? []), entry]);

    // Faculty unavailable check
    const faculty = facultyMap.get(entry.facultyId);
    if (faculty && faculty.unavailableSlots.includes(makeSlotKey(entry.day, entry.periodIndex))) {
      issues.push({
        id: `unavail-${entry.id}`,
        type: 'faculty_unavailable',
        severity: 'error',
        day: entry.day,
        periodIndex: entry.periodIndex,
        message: `${faculty.name} is marked unavailable on ${entry.day} P${entry.periodIndex + 1}.`,
        entryIds: [entry.id],
      });
    }

    // Room capacity and type check
    const room = roomMap.get(entry.roomId);
    const section = sectionMap.get(entry.sectionId);
    const subject = subjectMap.get(entry.subjectId);
    const alloc = allocMap.get(entry.allocationId);
    if (
      room &&
      section &&
      room.capacity !== undefined &&
      room.capacity > 0 &&
      section.studentCount > 0 &&
      room.capacity < section.studentCount
    ) {
      issues.push({
        id: `cap-${entry.id}`,
        type: 'room_capacity',
        severity: 'warning',
        day: entry.day,
        periodIndex: entry.periodIndex,
        message: `${room.name} (cap ${room.capacity}) is smaller than ${section.label} (${section.studentCount} students).`,
        entryIds: [entry.id],
      });
    }
    if (entry.roomId === OWN_CLASSROOM_ID && subject?.type === 'lab') {
      issues.push({
        id: `rtype-own-${entry.id}`,
        type: 'room_type_mismatch',
        severity: 'error',
        day: entry.day,
        periodIndex: entry.periodIndex,
        message: `Practical subject ${subject.shortName} requires a room/lab (cannot use Own Classroom).`,
        entryIds: [entry.id],
      });
    }
    if (room && room.type !== undefined && subject && alloc) {
      const req = getRequiredRoomType(alloc, subject);
      if (req === 'lab' && room.type !== 'lab') {
        issues.push({
          id: `rtype-${entry.id}`,
          type: 'room_type_mismatch',
          severity: 'error',
          day: entry.day,
          periodIndex: entry.periodIndex,
          message: `Lab subject ${subject.shortName} is placed in non-lab room ${room.name}.`,
          entryIds: [entry.id],
        });
      }
    }
  }

  for (const [, list] of byFacultySlot) {
    if (list.length > 1) {
      const fac = facultyMap.get(list[0].facultyId);
      const secNames = list.map((e) => sectionMap.get(e.sectionId)?.label ?? e.sectionId).join(' & ');
      issues.push({
        id: `fclash-${list[0].facultyId}-${list[0].day}-${list[0].periodIndex}`,
        type: 'faculty_clash',
        severity: 'error',
        day: list[0].day,
        periodIndex: list[0].periodIndex,
        message: `Faculty clash: ${fac?.name ?? list[0].facultyId} assigned to ${secNames} on ${list[0].day} P${list[0].periodIndex + 1}.`,
        entryIds: list.map((e) => e.id),
      });
    }
  }

  for (const [, list] of byRoomSlot) {
    if (list.length > 1) {
      const room = roomMap.get(list[0].roomId);
      const secNames = list.map((e) => sectionMap.get(e.sectionId)?.label ?? e.sectionId).join(' & ');
      issues.push({
        id: `rclash-${list[0].roomId}-${list[0].day}-${list[0].periodIndex}`,
        type: 'room_clash',
        severity: 'error',
        day: list[0].day,
        periodIndex: list[0].periodIndex,
        message: `Room clash: ${room?.name ?? list[0].roomId} double-booked for ${secNames} on ${list[0].day} P${list[0].periodIndex + 1}.`,
        entryIds: list.map((e) => e.id),
      });
    }
  }

  for (const [, list] of bySectionSlot) {
    if (list.length > 1) {
      const sec = sectionMap.get(list[0].sectionId);
      const subjNames = list.map((e) => subjectMap.get(e.subjectId)?.shortName ?? e.subjectId).join(' & ');
      issues.push({
        id: `sclash-${list[0].sectionId}-${list[0].day}-${list[0].periodIndex}`,
        type: 'section_clash',
        severity: 'error',
        day: list[0].day,
        periodIndex: list[0].periodIndex,
        message: `Section clash: ${sec?.label ?? list[0].sectionId} has ${subjNames} at the same slot (${list[0].day} P${list[0].periodIndex + 1}).`,
        entryIds: list.map((e) => e.id),
      });
    }
  }

  for (const [key, list] of byFacultyDay) {
    const [facultyId, day] = key.split('|') as [string, DayOfWeek];
    const fac = facultyMap.get(facultyId);
    if (fac && list.length > fac.maxHoursPerDay) {
      issues.push({
        id: `fday-${key}`,
        type: 'faculty_daily_limit',
        severity: 'warning',
        day,
        message: `${fac.name} has ${list.length} hrs on ${day} (max ${fac.maxHoursPerDay} hrs/day).`,
        entryIds: list.map((e) => e.id),
      });
    }
  }

  for (const [facultyId, list] of byFacultyWeek) {
    const fac = facultyMap.get(facultyId);
    if (fac && list.length > fac.maxHoursPerWeek) {
      issues.push({
        id: `fweek-${facultyId}`,
        type: 'faculty_weekly_limit',
        severity: 'warning',
        message: `${fac.name} has ${list.length} hrs/week (max ${fac.maxHoursPerWeek} hrs/week).`,
        entryIds: list.map((e) => e.id),
      });
    }
  }

  // Incomplete allocations check
  const hoursPlacedByAlloc = new Map<string, number>();
  for (const e of state.entries) {
    hoursPlacedByAlloc.set(e.allocationId, (hoursPlacedByAlloc.get(e.allocationId) ?? 0) + 1);
  }
  for (const alloc of state.allocations) {
    const subj = subjectMap.get(alloc.subjectId);
    const sec = sectionMap.get(alloc.sectionId);
    if (!subj || !sec) continue;
    const placed = hoursPlacedByAlloc.get(alloc.id) ?? 0;
    if (placed < subj.hoursPerWeek) {
      issues.push({
        id: `inc-${alloc.id}`,
        type: 'incomplete_allocation',
        severity: 'warning',
        message: `${sec.label} • ${subj.shortName}: ${placed}/${subj.hoursPerWeek} hrs scheduled.`,
        entryIds: [],
      });
    }
  }

  return issues;
}

export function moveEntryBlock(
  state: AppState,
  blockId: string,
  targetDay: DayOfWeek,
  targetStartPeriod: number,
  targetRoomId?: string
): { entries: TimetableEntry[]; clashes: ClashIssue[] } {
  const blockEntries = state.entries
    .filter((e) => e.blockId === blockId)
    .sort((a, b) => a.periodIndex - b.periodIndex);

  if (blockEntries.length === 0) {
    return { entries: state.entries, clashes: detectClashes(state) };
  }

  const span = blockEntries.length;
  const maxPeriod = state.settings.periods.length;
  const clampedStart = Math.max(0, Math.min(targetStartPeriod, maxPeriod - span));

  const remaining = state.entries.filter((e) => e.blockId !== blockId);
  const moved: TimetableEntry[] = blockEntries.map((entry, idx) => ({
    ...entry,
    day: targetDay,
    periodIndex: clampedStart + idx,
    roomId: targetRoomId ?? entry.roomId,
    isBlockStart: idx === 0,
  }));

  const nextEntries = [...remaining, ...moved];
  return {
    entries: nextEntries,
    clashes: detectClashes({ ...state, entries: nextEntries }),
  };
}
