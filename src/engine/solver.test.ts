import { describe, expect, it } from 'vitest';
import { AppState } from '../types/timetable';
import { detectClashes, generateTimetable, moveEntryBlock } from './solver';

const TEST_COLLEGE_STATE: AppState = {
  settings: {
    collegeCode: 'TEC',
    collegeName: 'Test Engineering College',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    periods: [
      { index: 0, label: 'P1', startTime: '09:00', endTime: '09:50' },
      { index: 1, label: 'P2', startTime: '09:50', endTime: '10:40' },
      { index: 2, label: 'P3', startTime: '10:55', endTime: '11:45' },
      { index: 3, label: 'P4', startTime: '11:45', endTime: '12:35' },
      { index: 4, label: 'P5', startTime: '13:30', endTime: '14:20' },
      { index: 5, label: 'P6', startTime: '14:20', endTime: '15:10' },
      { index: 6, label: 'P7', startTime: '15:10', endTime: '16:00' },
    ],
    breakAfterPeriods: [1],
    lunchAfterPeriod: 3,
  },
  rooms: [
    { id: 'r-lh101', name: 'LH-101', type: 'lecture', capacity: 70 },
    { id: 'r-lh102', name: 'LH-102', type: 'lecture', capacity: 70 },
    { id: 'r-lab1', name: 'CS Lab-1', type: 'lab', capacity: 65 },
  ],
  sections: [
    {
      id: 'sec-cse2a',
      department: 'CSE',
      year: 2,
      section: 'A',
      label: 'CSE • II Year A',
      studentCount: 60,
      homeRoomId: 'r-lh101',
    },
    {
      id: 'sec-cse2b',
      department: 'CSE',
      year: 2,
      section: 'B',
      label: 'CSE • II Year B',
      studentCount: 58,
      homeRoomId: 'r-lh102',
    },
  ],
  faculty: [
    {
      id: 'f-karthik',
      name: 'Dr. Karthik Raja',
      code: 'KR',
      department: 'CSE',
      maxHoursPerDay: 4,
      maxHoursPerWeek: 18,
      unavailableSlots: ['Mon-0', 'Fri-6'],
    },
    {
      id: 'f-meera',
      name: 'Prof. Meera Sundaram',
      code: 'MS',
      department: 'CSE',
      maxHoursPerDay: 4,
      maxHoursPerWeek: 18,
      unavailableSlots: ['Wed-4', 'Wed-5', 'Wed-6'],
    },
    {
      id: 'f-sanjay',
      name: 'Prof. Sanjay Narayanan',
      code: 'SN',
      department: 'CSE',
      maxHoursPerDay: 5,
      maxHoursPerWeek: 20,
      unavailableSlots: [],
    },
  ],
  subjects: [
    {
      id: 'sub-dsa',
      code: 'CS3301',
      name: 'Data Structures & Algorithms',
      shortName: 'DSA',
      type: 'theory',
      hoursPerWeek: 4,
      consecutiveHours: 1,
      color: 'indigo',
    },
    {
      id: 'sub-dbms',
      code: 'CS3302',
      name: 'Database Management Systems',
      shortName: 'DBMS',
      type: 'theory',
      hoursPerWeek: 4,
      consecutiveHours: 1,
      color: 'emerald',
    },
    {
      id: 'sub-dsalab',
      code: 'CS3311',
      name: 'DSA & DBMS Practical Lab',
      shortName: 'DSA/DBMS Lab',
      type: 'lab',
      hoursPerWeek: 3,
      consecutiveHours: 3,
      color: 'cyan',
    },
  ],
  allocations: [
    { id: 'al-1', sectionId: 'sec-cse2a', subjectId: 'sub-dsa', facultyId: 'f-karthik', roomTypeRequired: 'lecture' },
    { id: 'al-2', sectionId: 'sec-cse2a', subjectId: 'sub-dbms', facultyId: 'f-meera', roomTypeRequired: 'lecture' },
    { id: 'al-3', sectionId: 'sec-cse2a', subjectId: 'sub-dsalab', facultyId: 'f-karthik', roomTypeRequired: 'lab', preferredRoomId: 'r-lab1' },
    { id: 'al-4', sectionId: 'sec-cse2b', subjectId: 'sub-dsa', facultyId: 'f-sanjay', roomTypeRequired: 'lecture' },
    { id: 'al-5', sectionId: 'sec-cse2b', subjectId: 'sub-dbms', facultyId: 'f-meera', roomTypeRequired: 'lecture' },
    { id: 'al-6', sectionId: 'sec-cse2b', subjectId: 'sub-dsalab', facultyId: 'f-sanjay', roomTypeRequired: 'lab', preferredRoomId: 'r-lab1' },
  ],
  entries: [],
};

describe('Timetable Solver & Clash Detector', () => {
  it('generates a complete, clash-free timetable', () => {
    const result = generateTimetable(TEST_COLLEGE_STATE);

    expect(result.unplaced).toHaveLength(0);
    expect(result.stats.fillRate).toBe(100);
    expect(result.clashes).toHaveLength(0);
    expect(result.entries.length).toBe(result.stats.totalSlotsNeeded);
  });

  it('keeps multi-period lab blocks contiguous and never crosses lunch break', () => {
    const result = generateTimetable(TEST_COLLEGE_STATE);
    const labBlocks = new Map<string, number[]>();

    for (const entry of result.entries) {
      if (entry.span > 1) {
        const list = labBlocks.get(entry.blockId) ?? [];
        list.push(entry.periodIndex);
        labBlocks.set(entry.blockId, list);
      }
    }

    expect(labBlocks.size).toBeGreaterThan(0);
    for (const [, periods] of labBlocks) {
      const sorted = [...periods].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i]).toBe(sorted[i - 1] + 1);
      }
      const lunch = TEST_COLLEGE_STATE.settings.lunchAfterPeriod!;
      const crossesLunch = sorted[0] <= lunch && sorted[sorted.length - 1] > lunch;
      expect(crossesLunch).toBe(false);
    }
  });

  it('respects faculty unavailable slots', () => {
    const result = generateTimetable(TEST_COLLEGE_STATE);
    const facultyMap = new Map(TEST_COLLEGE_STATE.faculty.map((f) => [f.id, f]));

    for (const entry of result.entries) {
      const fac = facultyMap.get(entry.facultyId)!;
      expect(fac.unavailableSlots).not.toContain(`${entry.day}-${entry.periodIndex}`);
    }
  });

  it('detects clashes accurately when a block is manually moved onto an occupied slot', () => {
    const result = generateTimetable(TEST_COLLEGE_STATE);
    const firstEntry = result.entries.find((e) => e.span === 1)!;
    const conflictingTarget = result.entries.find(
      (e) =>
        e.blockId !== firstEntry.blockId &&
        e.sectionId === firstEntry.sectionId &&
        e.span === 1
    )!;

    const moved = moveEntryBlock(
      { ...TEST_COLLEGE_STATE, entries: result.entries },
      firstEntry.blockId,
      conflictingTarget.day,
      conflictingTarget.periodIndex
    );

    const clashes = detectClashes({ ...TEST_COLLEGE_STATE, entries: moved.entries });
    expect(clashes.some((c) => c.type === 'section_clash')).toBe(true);
  });

  it('fills 100% of 35 weekly periods across 10 sections without empty slots or clashes', () => {
    const departments = ['CSE', 'IT', 'ECE', 'EEE', 'AIDS', 'CSE-CS', 'MECH', 'CIVIL'];
    const sections = [
      ...departments.map((dept, i) => ({
        id: `sec-${i}`,
        department: dept,
        year: 2,
        section: 'A',
        label: `${dept} • II Year A`,
        studentCount: 0,
      })),
      {
        id: 'sec-8',
        department: 'CSE',
        year: 2,
        section: 'B',
        label: 'CSE • II Year B',
        studentCount: 0,
      },
      {
        id: 'sec-9',
        department: 'CSE',
        year: 3,
        section: 'A',
        label: 'CSE • III Year A',
        studentCount: 0,
      },
    ];

    const rooms = [
      ...sections.map((_, i) => ({ id: `lh-${i}`, name: `LH-${101 + i}` })),
      ...departments.map((d, i) => ({ id: `lab-${i}`, name: `${d} Lab` })),
    ];

    // 3 faculty per section group + shared faculty = 28 faculty, each <= 15 hrs/week
    const faculty = Array.from({ length: 30 }, (_, i) => ({
      id: `fac-${i}`,
      name: `Faculty ${i + 1}`,
      code: `F${String(i + 1).padStart(2, '0')}`,
      department: departments[i % departments.length],
      maxHoursPerDay: 5,
      maxHoursPerWeek: 18,
      unavailableSlots: [],
    }));

    // Template per section: 5 + 5 + 5 + 4 + 4 + 4(2x2) + 3(lab) + 3(lab) + 2(lib) = 35 hrs/week
    const subjects = [
      { id: 's-t1', code: 'MA3401', name: 'Maths', shortName: 'Maths', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'indigo' as const },
      { id: 's-t2', code: 'CC3402', name: 'Core I', shortName: 'Core I', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'emerald' as const },
      { id: 's-t3', code: 'CC3403', name: 'Core II', shortName: 'Core II', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'amber' as const },
      { id: 's-t4', code: 'CC3404', name: 'Core III', shortName: 'Core III', type: 'theory' as const, hoursPerWeek: 4, consecutiveHours: 1, continuousPeriods: null, color: 'rose' as const },
      { id: 's-el', code: 'PE3405', name: 'Elective', shortName: 'Elective', type: 'elective' as const, hoursPerWeek: 4, consecutiveHours: 1, continuousPeriods: null, color: 'violet' as const },
      { id: 's-int', code: 'IN3406', name: 'Integrated', shortName: 'Integrated', type: 'integrated' as const, hoursPerWeek: 4, consecutiveHours: 2, continuousPeriods: 2, color: 'orange' as const },
      { id: 's-l1', code: 'LB3411', name: 'Lab I', shortName: 'Lab I', type: 'lab' as const, hoursPerWeek: 3, consecutiveHours: 3, continuousPeriods: 3, color: 'cyan' as const },
      { id: 's-l2', code: 'LB3412', name: 'Lab II', shortName: 'Lab II', type: 'lab' as const, hoursPerWeek: 3, consecutiveHours: 3, continuousPeriods: 3, color: 'teal' as const },
      { id: 's-lib', code: 'LI3491', name: 'Library', shortName: 'Library', type: 'library' as const, hoursPerWeek: 2, consecutiveHours: 1, continuousPeriods: null, color: 'indigo' as const },
    ];

    const allocations = sections.flatMap((sec, sIdx) => {
      const fBase = (sIdx * 3) % faculty.length;
      const fId = (offset: number) => faculty[(fBase + offset) % faculty.length].id;
      const lhId = rooms[sIdx].id;
      const labId = rooms[sections.length + (sIdx % departments.length)].id;
      return [
        { id: `a-${sIdx}-0`, sectionId: sec.id, subjectId: 's-t1', facultyId: fId(0), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-1`, sectionId: sec.id, subjectId: 's-t2', facultyId: fId(1), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-2`, sectionId: sec.id, subjectId: 's-t3', facultyId: fId(2), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-3`, sectionId: sec.id, subjectId: 's-t4', facultyId: fId(3), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-4`, sectionId: sec.id, subjectId: 's-el', facultyId: fId(4), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-5`, sectionId: sec.id, subjectId: 's-int', facultyId: fId(5), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-6`, sectionId: sec.id, subjectId: 's-l1', facultyId: fId(0), roomTypeRequired: 'lab' as const, preferredRoomId: labId },
        { id: `a-${sIdx}-7`, sectionId: sec.id, subjectId: 's-l2', facultyId: fId(1), roomTypeRequired: 'lab' as const, preferredRoomId: labId },
        { id: `a-${sIdx}-8`, sectionId: sec.id, subjectId: 's-lib', facultyId: fId(2), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
      ];
    });

    const fullCollegeState: AppState = {
      settings: TEST_COLLEGE_STATE.settings,
      sections,
      rooms,
      faculty,
      subjects,
      allocations,
      entries: [],
    };

    const result = generateTimetable(fullCollegeState);
    expect(result.unplaced).toHaveLength(0);
    expect(result.stats.totalSlotsNeeded).toBe(350);
    expect(result.stats.placedSlots).toBe(350);
    expect(result.clashes).toHaveLength(0);
  });

  it('fills 100% of 40 weekly periods (8/day) across 23 multi-section departments (920 slots)', () => {
    const deptCounts: Array<[string, string[]]> = [
      ['CSE', ['A', 'B', 'C', 'D']],
      ['MECH', ['A', 'B', 'C', 'D']],
      ['IT', ['A', 'B', 'C', 'D']],
      ['ECE', ['A', 'B']],
      ['EEE', ['A', 'B']],
      ['AI&DS', ['A', 'B', 'C']],
      ['CSE-CS', ['A']],
      ['CIVIL', ['A', 'B', 'C']],
    ];

    const sections = deptCounts.flatMap(([dept, secs]) =>
      secs.map((sec) => ({
        id: `sec-${dept}-${sec}`,
        department: dept,
        year: 2,
        section: sec,
        label: `${dept} • II Year ${sec}`,
        studentCount: 0,
      }))
    );

    const rooms = [
      ...sections.map((s) => ({ id: `lh-${s.id}`, name: `LH-${s.department}-${s.section}` })),
      ...deptCounts.map(([dept]) => ({ id: `lab-${dept}-1`, name: `${dept} Lab-1` })),
      ...deptCounts.map(([dept]) => ({ id: `lab-${dept}-2`, name: `${dept} Lab-2` })),
    ];

    // 70 faculty (~13.1 hrs/week average, max 18 hrs/week)
    const faculty = Array.from({ length: 70 }, (_, i) => ({
      id: `fac-${i}`,
      name: `Faculty ${i + 1}`,
      code: `F${String(i + 1).padStart(2, '0')}`,
      department: deptCounts[i % deptCounts.length][0],
      maxHoursPerDay: 5,
      maxHoursPerWeek: 18,
      unavailableSlots: [],
    }));

    // 8 periods/day * 5 days = 40 periods/week per section:
    // 5 + 5 + 5 + 5 + 4 + 4 + 4(2x2) + 3(lab) + 3(lab) + 2(lib) = 40
    const subjects = [
      { id: 's-t1', code: 'MA3401', name: 'Maths', shortName: 'Maths', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'indigo' as const },
      { id: 's-t2', code: 'CC3402', name: 'Core I', shortName: 'Core I', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'emerald' as const },
      { id: 's-t3', code: 'CC3403', name: 'Core II', shortName: 'Core II', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'amber' as const },
      { id: 's-t4', code: 'CC3404', name: 'Core III', shortName: 'Core III', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'rose' as const },
      { id: 's-t5', code: 'CC3405', name: 'Core IV', shortName: 'Core IV', type: 'theory' as const, hoursPerWeek: 4, consecutiveHours: 1, continuousPeriods: null, color: 'cyan' as const },
      { id: 's-el', code: 'PE3406', name: 'Elective', shortName: 'Elective', type: 'elective' as const, hoursPerWeek: 4, consecutiveHours: 1, continuousPeriods: null, color: 'violet' as const },
      { id: 's-int', code: 'IN3407', name: 'Integrated', shortName: 'Integrated', type: 'integrated' as const, hoursPerWeek: 4, consecutiveHours: 2, continuousPeriods: 2, color: 'orange' as const },
      { id: 's-l1', code: 'LB3411', name: 'Lab I', shortName: 'Lab I', type: 'lab' as const, hoursPerWeek: 3, consecutiveHours: 3, continuousPeriods: 3, color: 'teal' as const },
      { id: 's-l2', code: 'LB3412', name: 'Lab II', shortName: 'Lab II', type: 'lab' as const, hoursPerWeek: 3, consecutiveHours: 3, continuousPeriods: 3, color: 'indigo' as const },
      { id: 's-lib', code: 'LI3491', name: 'Library', shortName: 'Library', type: 'library' as const, hoursPerWeek: 2, consecutiveHours: 1, continuousPeriods: null, color: 'emerald' as const },
    ];

    const allocations = sections.flatMap((sec, sIdx) => {
      const fBase = (sIdx * 3) % faculty.length;
      const fId = (offset: number) => faculty[(fBase + offset) % faculty.length].id;
      const lhId = `lh-${sec.id}`;
      const lab1Id = `lab-${sec.department}-1`;
      const lab2Id = `lab-${sec.department}-2`;
      return [
        { id: `a-${sIdx}-0`, sectionId: sec.id, subjectId: 's-t1', facultyId: fId(0), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-1`, sectionId: sec.id, subjectId: 's-t2', facultyId: fId(1), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-2`, sectionId: sec.id, subjectId: 's-t3', facultyId: fId(2), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-3`, sectionId: sec.id, subjectId: 's-t4', facultyId: fId(3), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-4`, sectionId: sec.id, subjectId: 's-t5', facultyId: fId(4), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-5`, sectionId: sec.id, subjectId: 's-el', facultyId: fId(5), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-6`, sectionId: sec.id, subjectId: 's-int', facultyId: fId(6), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
        { id: `a-${sIdx}-7`, sectionId: sec.id, subjectId: 's-l1', facultyId: fId(0), roomTypeRequired: 'lab' as const, preferredRoomId: lab1Id },
        { id: `a-${sIdx}-8`, sectionId: sec.id, subjectId: 's-l2', facultyId: fId(1), roomTypeRequired: 'lab' as const, preferredRoomId: lab2Id },
        { id: `a-${sIdx}-9`, sectionId: sec.id, subjectId: 's-lib', facultyId: fId(2), roomTypeRequired: 'lecture' as const, preferredRoomId: lhId },
      ];
    });

    const eightPeriodSettings = {
      ...TEST_COLLEGE_STATE.settings,
      periods: [
        ...TEST_COLLEGE_STATE.settings.periods,
        { index: 7, label: 'P8', startTime: '16:00', endTime: '16:50' },
      ],
    };

    const result = generateTimetable({
      settings: eightPeriodSettings,
      sections,
      rooms,
      faculty,
      subjects,
      allocations,
      entries: [],
    });

    expect(sections).toHaveLength(23);
    expect(result.unplaced).toHaveLength(0);
    expect(result.stats.totalSlotsNeeded).toBe(920);
    expect(result.stats.placedSlots).toBe(920);
    expect(result.clashes).toHaveLength(0);
  });

  it('schedules 23 sections (920 periods) using Own Classroom by default and only shared Labs/Library/Seminar rooms', () => {
    const deptCounts: Array<[string, string[]]> = [
      ['CSE', ['A', 'B', 'C', 'D']],
      ['MECH', ['A', 'B', 'C', 'D']],
      ['IT', ['A', 'B', 'C', 'D']],
      ['ECE', ['A', 'B']],
      ['EEE', ['A', 'B']],
      ['AI&DS', ['A', 'B', 'C']],
      ['CSE-CS', ['A']],
      ['CIVIL', ['A', 'B', 'C']],
    ];

    const sections = deptCounts.flatMap(([dept, secs]) =>
      secs.map((sec) => ({
        id: `sec-${dept}-${sec}`,
        department: dept,
        year: 2,
        section: sec,
        label: `${dept} • II Year ${sec}`,
        studentCount: 0,
      }))
    );

    // ONLY shared facilities (no 23 separate lecture halls needed!)
    // 23 sections * 2 labs = 46 lab blocks -> 10 shared lab rooms (<=5 blocks/lab) + 1 Library + 1 Seminar Hall
    const sharedRooms = [
      { id: 'lab-1', name: 'CSE Lab-1' },
      { id: 'lab-2', name: 'CSE Lab-2' },
      { id: 'lab-3', name: 'IT Lab-1' },
      { id: 'lab-4', name: 'IT Lab-2' },
      { id: 'lab-5', name: 'ECE-EEE Lab' },
      { id: 'lab-6', name: 'AI-Cyber Lab' },
      { id: 'lab-7', name: 'MECH Lab-1' },
      { id: 'lab-8', name: 'MECH Lab-2' },
      { id: 'lab-9', name: 'CIVIL Lab-1' },
      { id: 'lab-10', name: 'CIVIL Lab-2' },
      { id: 'lib-1', name: 'Central Library' },
      { id: 'sem-1', name: 'Seminar Hall' },
    ];

    const faculty = Array.from({ length: 70 }, (_, i) => ({
      id: `fac-${i}`,
      name: `Faculty ${i + 1}`,
      code: `F${String(i + 1).padStart(2, '0')}`,
      department: deptCounts[i % deptCounts.length][0],
      maxHoursPerDay: 5,
      maxHoursPerWeek: 18,
      unavailableSlots: [],
    }));

    const subjects = [
      { id: 's-t1', code: 'MA3401', name: 'Maths', shortName: 'Maths', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'indigo' as const },
      { id: 's-t2', code: 'CC3402', name: 'Core I', shortName: 'Core I', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'emerald' as const },
      { id: 's-t3', code: 'CC3403', name: 'Core II', shortName: 'Core II', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'amber' as const },
      { id: 's-t4', code: 'CC3404', name: 'Core III', shortName: 'Core III', type: 'theory' as const, hoursPerWeek: 5, consecutiveHours: 1, continuousPeriods: null, color: 'rose' as const },
      { id: 's-t5', code: 'CC3405', name: 'Core IV', shortName: 'Core IV', type: 'theory' as const, hoursPerWeek: 4, consecutiveHours: 1, continuousPeriods: null, color: 'cyan' as const },
      { id: 's-el', code: 'PE3406', name: 'Elective', shortName: 'Elective', type: 'elective' as const, hoursPerWeek: 4, consecutiveHours: 1, continuousPeriods: null, color: 'violet' as const },
      { id: 's-int', code: 'IN3407', name: 'Integrated', shortName: 'Integrated', type: 'integrated' as const, hoursPerWeek: 4, consecutiveHours: 2, continuousPeriods: 2, color: 'orange' as const },
      { id: 's-l1', code: 'LB3411', name: 'Lab I', shortName: 'Lab I', type: 'lab' as const, hoursPerWeek: 3, consecutiveHours: 3, continuousPeriods: 3, color: 'teal' as const },
      { id: 's-l2', code: 'LB3412', name: 'Lab II', shortName: 'Lab II', type: 'lab' as const, hoursPerWeek: 3, consecutiveHours: 3, continuousPeriods: 3, color: 'indigo' as const },
      { id: 's-lib', code: 'LI3491', name: 'Library', shortName: 'Library', type: 'library' as const, hoursPerWeek: 2, consecutiveHours: 1, continuousPeriods: null, color: 'emerald' as const },
    ];

    const allocations = sections.flatMap((sec, sIdx) => {
      const fBase = (sIdx * 3) % faculty.length;
      const fId = (offset: number) => faculty[(fBase + offset) % faculty.length].id;
      const lab1 = sharedRooms[sIdx % 10].id;
      const lab2 = sharedRooms[(sIdx + 1) % 10].id;
      return [
        // Theory & Integrated leave preferredRoomId undefined => Own Classroom!
        { id: `a-${sIdx}-0`, sectionId: sec.id, subjectId: 's-t1', facultyId: fId(0), roomTypeRequired: 'lecture' as const },
        { id: `a-${sIdx}-1`, sectionId: sec.id, subjectId: 's-t2', facultyId: fId(1), roomTypeRequired: 'lecture' as const },
        { id: `a-${sIdx}-2`, sectionId: sec.id, subjectId: 's-t3', facultyId: fId(2), roomTypeRequired: 'lecture' as const },
        { id: `a-${sIdx}-3`, sectionId: sec.id, subjectId: 's-t4', facultyId: fId(3), roomTypeRequired: 'lecture' as const },
        { id: `a-${sIdx}-4`, sectionId: sec.id, subjectId: 's-t5', facultyId: fId(4), roomTypeRequired: 'lecture' as const },
        { id: `a-${sIdx}-5`, sectionId: sec.id, subjectId: 's-el', facultyId: fId(5), roomTypeRequired: 'lecture' as const },
        { id: `a-${sIdx}-6`, sectionId: sec.id, subjectId: 's-int', facultyId: fId(6), roomTypeRequired: 'lecture' as const },
        // Shared labs + Library
        { id: `a-${sIdx}-7`, sectionId: sec.id, subjectId: 's-l1', facultyId: fId(0), roomTypeRequired: 'lab' as const, preferredRoomId: lab1 },
        { id: `a-${sIdx}-8`, sectionId: sec.id, subjectId: 's-l2', facultyId: fId(1), roomTypeRequired: 'lab' as const, preferredRoomId: lab2 },
        { id: `a-${sIdx}-9`, sectionId: sec.id, subjectId: 's-lib', facultyId: fId(2), roomTypeRequired: 'lecture' as const, preferredRoomId: 'lib-1' },
      ];
    });

    const eightPeriodSettings = {
      ...TEST_COLLEGE_STATE.settings,
      periods: [
        ...TEST_COLLEGE_STATE.settings.periods,
        { index: 7, label: 'P8', startTime: '16:00', endTime: '16:50' },
      ],
    };

    const result = generateTimetable({
      settings: eightPeriodSettings,
      sections,
      rooms: sharedRooms,
      faculty,
      subjects,
      allocations,
      entries: [],
    });

    expect(result.unplaced).toHaveLength(0);
    expect(result.stats.totalSlotsNeeded).toBe(920);
    expect(result.stats.placedSlots).toBe(920);
    expect(result.clashes).toHaveLength(0);
    expect(result.entries.some((e) => e.roomId === '__own_classroom__')).toBe(true);
  });

  it('enforces Course Type room rules: THEORY uses Own Classroom, PRACTICAL requires a room, INTEGRATED is optional', () => {
    const baseSection = {
      id: 'sec-1',
      department: 'IT',
      year: 2,
      section: 'A',
      label: 'IT • II Year A',
      studentCount: 0,
    };
    const baseFaculty = [
      {
        id: 'f-1',
        name: 'Prof. One',
        code: 'IT01',
        department: 'IT',
        maxHoursPerDay: 6,
        maxHoursPerWeek: 20,
        unavailableSlots: [],
      },
    ];
    const subjects = [
      {
        id: 's-theory',
        code: 'T101',
        name: 'Algorithms',
        shortName: 'Algorithms',
        type: 'theory' as const,
        hoursPerWeek: 2,
        consecutiveHours: 1,
        continuousPeriods: null,
        color: 'indigo' as const,
      },
      {
        id: 's-prac',
        code: 'P101',
        name: 'Algorithms Lab',
        shortName: 'Algo Lab',
        type: 'lab' as const,
        hoursPerWeek: 2,
        consecutiveHours: 2,
        continuousPeriods: 2,
        color: 'cyan' as const,
      },
      {
        id: 's-int-own',
        code: 'I101',
        name: 'OS Integrated',
        shortName: 'OS Int',
        type: 'integrated' as const,
        hoursPerWeek: 2,
        consecutiveHours: 2,
        continuousPeriods: 2,
        color: 'emerald' as const,
      },
      {
        id: 's-int-room',
        code: 'I102',
        name: 'CN Integrated',
        shortName: 'CN Int',
        type: 'integrated' as const,
        hoursPerWeek: 2,
        consecutiveHours: 2,
        continuousPeriods: 2,
        color: 'amber' as const,
      },
    ];
    const allocations = [
      // Even if a preferredRoomId were passed on theory, untyped mode keeps it in Own Classroom
      { id: 'a-t', sectionId: 'sec-1', subjectId: 's-theory', facultyId: 'f-1', roomTypeRequired: 'lecture' as const, preferredRoomId: 'r-shared' },
      { id: 'a-p', sectionId: 'sec-1', subjectId: 's-prac', facultyId: 'f-1', roomTypeRequired: 'lab' as const },
      { id: 'a-io', sectionId: 'sec-1', subjectId: 's-int-own', facultyId: 'f-1', roomTypeRequired: 'lecture' as const },
      { id: 'a-ir', sectionId: 'sec-1', subjectId: 's-int-room', facultyId: 'f-1', roomTypeRequired: 'lecture' as const, preferredRoomId: 'r-shared' },
    ];

    // 1. No shared rooms: PRACTICAL must be unplaced with a clear message; THEORY & INTEGRATED(no room) still place in Own Classroom
    const noRoomResult = generateTimetable({
      settings: TEST_COLLEGE_STATE.settings,
      sections: [baseSection],
      rooms: [],
      faculty: baseFaculty,
      subjects,
      allocations: allocations.slice(0, 3),
      entries: [],
    });
    expect(noRoomResult.unplaced).toHaveLength(1);
    expect(noRoomResult.unplaced[0].subjectId).toBe('s-prac');
    expect(noRoomResult.unplaced[0].reason).toContain('requires a room/lab');
    expect(
      noRoomResult.entries
        .filter((e) => e.subjectId === 's-theory' || e.subjectId === 's-int-own')
        .every((e) => e.roomId === '__own_classroom__')
    ).toBe(true);

    // 2. With shared room: THEORY & INTEGRATED(optional) use Own Classroom, PRACTICAL & INTEGRATED(room) use r-shared
    const withRoomResult = generateTimetable({
      settings: TEST_COLLEGE_STATE.settings,
      sections: [baseSection],
      rooms: [{ id: 'r-shared', name: 'IT Lab-1' }],
      faculty: baseFaculty,
      subjects,
      allocations,
      entries: [],
    });
    expect(withRoomResult.unplaced).toHaveLength(0);
    expect(withRoomResult.clashes).toHaveLength(0);
    expect(
      withRoomResult.entries
        .filter((e) => e.subjectId === 's-theory')
        .every((e) => e.roomId === '__own_classroom__')
    ).toBe(true);
    expect(
      withRoomResult.entries
        .filter((e) => e.subjectId === 's-prac')
        .every((e) => e.roomId === 'r-shared')
    ).toBe(true);
    expect(
      withRoomResult.entries
        .filter((e) => e.subjectId === 's-int-own')
        .every((e) => e.roomId === '__own_classroom__')
    ).toBe(true);
    expect(
      withRoomResult.entries
        .filter((e) => e.subjectId === 's-int-room')
        .every((e) => e.roomId === 'r-shared')
    ).toBe(true);
  });

  it('schedules split INTEGRATED (classroom + room) and PRACTICAL via roomHoursPerWeek & continuousRoomPeriods', () => {
    const baseSection = {
      id: 'sec-split',
      department: 'IT',
      year: 2,
      section: 'A',
      label: 'IT • II Year A',
      studentCount: 0,
    };
    const baseFaculty = [
      {
        id: 'f-split',
        name: 'Prof. Split',
        code: 'IT02',
        department: 'IT',
        maxHoursPerDay: 6,
        maxHoursPerWeek: 20,
        unavailableSlots: [],
      },
    ];
    const integratedSub = {
      id: 's-int-split',
      code: '23CS203I',
      name: 'Operating Systems',
      shortName: 'OS',
      type: 'integrated' as const,
      hoursPerWeek: 5,
      consecutiveHours: 1,
      continuousPeriods: null,
      roomHoursPerWeek: 2,
      continuousRoomPeriods: 2,
      color: 'indigo' as const,
    };
    const practicalSub = {
      id: 's-prac-split',
      code: '23CS204L',
      name: 'Data Structures Lab',
      shortName: 'DS Lab',
      type: 'lab' as const,
      hoursPerWeek: 3,
      consecutiveHours: 3,
      continuousPeriods: null,
      roomHoursPerWeek: 3,
      continuousRoomPeriods: 3,
      color: 'cyan' as const,
    };

    // 1. INTEGRATED split with 3 classroom periods + 2 contiguous room periods, and PRACTICAL 3 contiguous room periods
    const result = generateTimetable({
      settings: TEST_COLLEGE_STATE.settings,
      sections: [baseSection],
      rooms: [{ id: 'r-lab', name: 'IT Lab-1' }],
      faculty: baseFaculty,
      subjects: [integratedSub, practicalSub],
      allocations: [
        {
          id: 'al-int',
          sectionId: 'sec-split',
          subjectId: 's-int-split',
          facultyId: 'f-split',
          roomTypeRequired: 'lecture' as const,
          preferredRoomId: 'r-lab',
        },
        {
          id: 'al-prac',
          sectionId: 'sec-split',
          subjectId: 's-prac-split',
          facultyId: 'f-split',
          roomTypeRequired: 'lab' as const,
          preferredRoomId: 'r-lab',
        },
      ],
      entries: [],
    });

    expect(result.unplaced).toHaveLength(0);
    expect(result.clashes).toHaveLength(0);
    expect(result.stats.totalSlotsNeeded).toBe(8);
    expect(result.stats.placedSlots).toBe(8);

    const intEntries = result.entries.filter((e) => e.subjectId === 's-int-split');
    expect(intEntries).toHaveLength(5);

    const intClass = intEntries.filter((e) => e.roomId === '__own_classroom__');
    const intRoom = intEntries.filter((e) => e.roomId === 'r-lab');
    expect(intClass).toHaveLength(3);
    expect(intClass.every((e) => e.span === 1)).toBe(true);
    expect(intRoom).toHaveLength(2);
    expect(intRoom.every((e) => e.span === 2)).toBe(true);
    const intRoomPeriods = intRoom.map((e) => e.periodIndex).sort((a, b) => a - b);
    expect(intRoomPeriods[1]).toBe(intRoomPeriods[0] + 1);
    expect(intRoom[0].day).toBe(intRoom[1].day);

    const pracEntries = result.entries.filter((e) => e.subjectId === 's-prac-split');
    expect(pracEntries).toHaveLength(3);
    expect(pracEntries.every((e) => e.roomId === 'r-lab' && e.span === 3)).toBe(true);
    const pracPeriods = pracEntries.map((e) => e.periodIndex).sort((a, b) => a - b);
    expect(pracPeriods[1]).toBe(pracPeriods[0] + 1);
    expect(pracPeriods[2]).toBe(pracPeriods[1] + 1);

    // 2. Without any shared room, PRACTICAL reports unplaced
    const noRoomResult = generateTimetable({
      settings: TEST_COLLEGE_STATE.settings,
      sections: [baseSection],
      rooms: [],
      faculty: baseFaculty,
      subjects: [practicalSub],
      allocations: [
        {
          id: 'al-prac-noroom',
          sectionId: 'sec-split',
          subjectId: 's-prac-split',
          facultyId: 'f-split',
          roomTypeRequired: 'lab' as const,
        },
      ],
      entries: [],
    });

    expect(noRoomResult.unplaced).toHaveLength(1);
    expect(noRoomResult.unplaced[0].subjectId).toBe('s-prac-split');
    expect(noRoomResult.unplaced[0].reason).toContain('requires a room/lab');
  });
});
