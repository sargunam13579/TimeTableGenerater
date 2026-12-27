import { describe, expect, it } from 'vitest';
import { OWN_CLASSROOM_ID } from '../engine/solver';
import { AppState, Faculty } from '../types/timetable';
import { buildFacultyEmailPayload } from './emailTemplate';

const BASE_STATE: AppState = {
  settings: {
    collegeCode: '1120',
    collegeName: 'Velammal <Engineering> & Tech',
    days: ['Mon', 'Tue'],
    periods: [
      { index: 0, label: 'P1', startTime: '08:30', endTime: '09:20' },
      { index: 1, label: 'P2', startTime: '09:20', endTime: '10:10' },
      { index: 2, label: 'P3', startTime: '10:25', endTime: '11:15' },
      { index: 3, label: 'P4', startTime: '11:15', endTime: '12:05' },
    ],
    breakAfterPeriods: [0],
    lunchAfterPeriod: 1,
  },
  sections: [
    {
      id: 'sec-1',
      department: 'IT',
      year: 2,
      section: 'A',
      label: 'IT • II Year A',
      studentCount: 0,
    },
  ],
  faculty: [],
  rooms: [{ id: 'lab-1', name: 'IT Lab-1' }],
  subjects: [
    {
      id: 'sub-1',
      code: '23IT201T',
      name: 'Data Structures & "Algorithms"',
      shortName: 'DSA',
      type: 'theory',
      hoursPerWeek: 1,
      consecutiveHours: 1,
      color: 'indigo',
    },
    {
      id: 'sub-2',
      code: '23IT202L',
      name: 'DSA Lab',
      shortName: 'DSA Lab',
      type: 'lab',
      hoursPerWeek: 2,
      consecutiveHours: 2,
      color: 'cyan',
    },
  ],
  allocations: [],
  entries: [
    {
      id: 'e1',
      blockId: 'b1',
      allocationId: 'a1',
      sectionId: 'sec-1',
      subjectId: 'sub-1',
      facultyId: 'f1',
      roomId: OWN_CLASSROOM_ID,
      day: 'Mon',
      periodIndex: 0,
      span: 1,
      isBlockStart: true,
    },
    {
      id: 'e2',
      blockId: 'b2',
      allocationId: 'a2',
      sectionId: 'sec-1',
      subjectId: 'sub-2',
      facultyId: 'f1',
      roomId: 'lab-1',
      day: 'Mon',
      periodIndex: 2,
      span: 2,
      isBlockStart: true,
    },
    {
      id: 'e3',
      blockId: 'b2',
      allocationId: 'a2',
      sectionId: 'sec-1',
      subjectId: 'sub-2',
      facultyId: 'f1',
      roomId: 'lab-1',
      day: 'Mon',
      periodIndex: 3,
      span: 2,
      isBlockStart: false,
    },
  ],
};

describe('buildFacultyEmailPayload', () => {
  it('returns null when faculty has no email', () => {
    const fac: Faculty = {
      id: 'f1',
      name: 'Dr. Test',
      code: 'IT01',
      department: 'IT',
      maxHoursPerDay: 5,
      maxHoursPerWeek: 18,
      unavailableSlots: [],
    };
    expect(buildFacultyEmailPayload(BASE_STATE, fac)).toBeNull();
  });

  it('builds escaped HTML and plain-text timetable email with Break, Lunch, Own Class, and merged lab block', () => {
    const fac: Faculty = {
      id: 'f1',
      name: 'Dr. A & B',
      code: 'IT01',
      email: 'dr.ab@gmail.com',
      department: 'IT',
      maxHoursPerDay: 5,
      maxHoursPerWeek: 18,
      unavailableSlots: [],
    };

    const payload = buildFacultyEmailPayload(BASE_STATE, fac);
    expect(payload).not.toBeNull();
    expect(payload!.to).toBe('dr.ab@gmail.com');
    expect(payload!.subject).toContain('IT01');
    expect(payload!.subject).toContain('Dr. A & B');

    // Escaped HTML assertions
    expect(payload!.html).toContain('Velammal &lt;Engineering&gt; &amp; Tech (1120)');
    expect(payload!.html).toContain('Dr. A &amp; B');
    expect(payload!.html).toContain('Data Structures &amp; &quot;Algorithms&quot;');
    expect(payload!.html).toContain('23IT201T');
    expect(payload!.html).toContain('IT • II Year A');
    expect(payload!.html).toContain('Own Class');
    expect(payload!.html).toContain('IT Lab-1');
    expect(payload!.html).toContain('Break');
    expect(payload!.html).toContain('Lunch');
    expect(payload!.html).toContain('colspan="2"');

    // Plain-text assertions
    expect(payload!.text).toContain('Total Weekly Periods: 3');
    expect(payload!.text).toContain('23IT201T');
    expect(payload!.text).toContain('Own Class');
    expect(payload!.text).toContain('IT Lab-1');
    expect(payload!.text).toContain('IT01-Timetable.pdf');

    // Structured PDF data assertions
    expect(payload!.pdfData).toBeDefined();
    expect(payload!.pdfData!.filename).toBe('IT01-Timetable.pdf');
    expect(payload!.pdfData!.totalPeriods).toBe(3);
    expect(payload!.pdfData!.columns).toHaveLength(6); // P1, Break, P2, Lunch, P3, P4
    const monRow = payload!.pdfData!.rows.find((r) => r.day === 'Mon')!;
    const mergedLabCell = monRow.cells.find((c) => c.kind === 'class' && c.colSpan === 2);
    expect(mergedLabCell).toBeDefined();
  });
});
