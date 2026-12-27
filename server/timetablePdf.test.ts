import { describe, expect, it } from 'vitest';
import {
  generateFacultyTimetablePdf,
  sanitizePdfFilename,
  toPdfSafeText,
} from './timetablePdf.mjs';

describe('timetablePdf generator', () => {
  it('sanitizes PDF filenames and strips unsupported non-Latin1 glyphs cleanly', () => {
    expect(sanitizePdfFilename('IT01')).toBe('IT01-Timetable.pdf');
    expect(sanitizePdfFilename('CS / Lab 01!')).toBe('CS-Lab-01-Timetable.pdf');
    expect(sanitizePdfFilename('')).toBe('Faculty-Timetable.pdf');

    expect(toPdfSafeText('Velammal — Engineering • 2026')).toBe(
      'Velammal - Engineering | 2026'
    );
    expect(toPdfSafeText('தமிழர் மரபு / Heritage of Tamils')).toBe(
      'Heritage of Tamils'
    );
  });

  it('generates a valid PDF binary with merged multi-period lab blocks', async () => {
    const result = await generateFacultyTimetablePdf({
      filename: 'IT01-Timetable.pdf',
      collegeTitle: 'Velammal Engineering College (1120)',
      facultyName: 'Dr. JEEVAA KATIRAVAN',
      facultyCode: 'IT01',
      department: 'B.TECH. INFORMATION TECHNOLOGY',
      totalPeriods: 3,
      columns: [
        { kind: 'period', label: 'P1', startTime: '08:30', endTime: '09:20' },
        { kind: 'break', label: 'Break' },
        { kind: 'period', label: 'P2', startTime: '09:35', endTime: '10:25' },
        { kind: 'period', label: 'P3', startTime: '10:25', endTime: '11:15' },
      ],
      rows: [
        {
          day: 'Mon',
          cells: [
            {
              kind: 'class',
              colSpan: 1,
              subjectName: 'தமிழர் மரபு / Heritage of Tamils',
              subjectCode: '23GE101T',
              sectionLabel: 'IT • I Year A',
              roomLabel: 'Own Class',
            },
            { kind: 'break', label: 'Break' },
            {
              kind: 'class',
              colSpan: 2,
              subjectName: 'Python Programming Laboratory',
              subjectCode: '23CS102L',
              spanBadge: '2h Practical',
              sectionLabel: 'IT • I Year A',
              roomLabel: 'IT Lab-1',
            },
            { kind: 'skip' },
          ],
        },
        {
          day: 'Tue',
          cells: [
            { kind: 'empty' },
            { kind: 'break', label: 'Break' },
            { kind: 'empty' },
            { kind: 'empty' },
          ],
        },
      ],
    });

    expect(result.filename).toBe('IT01-Timetable.pdf');
    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(result.buffer.subarray(-6).toString('ascii')).toContain('%%EOF');
    expect(result.base64.length).toBeGreaterThan(500);
  });
});
