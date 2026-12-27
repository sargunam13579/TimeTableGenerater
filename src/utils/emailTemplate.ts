import { OWN_CLASSROOM_ID } from '../engine/solver';
import { AppState, DayOfWeek, Faculty, TimetableEntry } from '../types/timetable';

export type FacultyPdfColumn =
  | { kind: 'period'; label: string; startTime: string; endTime: string }
  | { kind: 'break'; label: string };

export type FacultyPdfCell =
  | { kind: 'break'; label: string }
  | { kind: 'empty' }
  | { kind: 'skip' }
  | {
      kind: 'class';
      colSpan: number;
      subjectName: string;
      subjectCode: string;
      spanBadge?: string;
      sectionLabel: string;
      roomLabel: string;
    }
  | {
      kind: 'multi';
      items: Array<{
        subjectName: string;
        subjectCode: string;
        sectionLabel: string;
        roomLabel: string;
      }>;
    };

export interface FacultyPdfRow {
  day: string;
  cells: FacultyPdfCell[];
}

export interface FacultyTimetablePdfData {
  filename: string;
  collegeTitle: string;
  facultyName: string;
  facultyCode: string;
  department: string;
  totalPeriods: number;
  columns: FacultyPdfColumn[];
  rows: FacultyPdfRow[];
}

export interface FacultyEmailMessage {
  to: string;
  facultyId: string;
  facultyName: string;
  facultyCode: string;
  subject: string;
  html: string;
  text: string;
  pdfData?: FacultyTimetablePdfData;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPdfFilename(facultyCode: string): string {
  const safe = facultyCode.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${safe || 'Faculty'}-Timetable.pdf`;
}

function buildColumns(state: AppState): Array<
  { kind: 'period'; periodIndex: number } | { kind: 'break'; label: string }
> {
  const cols: Array<
    { kind: 'period'; periodIndex: number } | { kind: 'break'; label: string }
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
}

function getMergeInfo(
  state: AppState,
  entries: TimetableEntry[],
  day: DayOfWeek,
  entry: TimetableEntry
): { mergeCount: number; skipRender: boolean } {
  if (entry.span <= 1) return { mergeCount: 1, skipRender: false };

  const blockPeers = entries
    .filter((e) => e.blockId === entry.blockId && e.day === day)
    .sort((a, b) => a.periodIndex - b.periodIndex);

  if (blockPeers.length <= 1) return { mergeCount: 1, skipRender: false };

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
    const slotPeers = entries.filter(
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
}

export function buildFacultyEmailPayload(
  state: AppState,
  faculty: Faculty
): FacultyEmailMessage | null {
  const email = faculty.email?.trim();
  if (!email) return null;

  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
  const sectionMap = new Map(state.sections.map((s) => [s.id, s]));
  const roomMap = new Map(state.rooms.map((r) => [r.id, r]));

  const entries = state.entries.filter((e) => e.facultyId === faculty.id);
  const totalPeriods = entries.length;
  const collegeName = state.settings.collegeName.trim() || 'College Timetable';
  const collegeCode = state.settings.collegeCode.trim();
  const collegeTitle = collegeCode ? `${collegeName} (${collegeCode})` : collegeName;
  const pdfFilename = buildPdfFilename(faculty.code);

  const columns = buildColumns(state);

  const pdfColumns: FacultyPdfColumn[] = columns.map((col) => {
    if (col.kind === 'break') {
      return { kind: 'break', label: col.label };
    }
    const period = state.settings.periods[col.periodIndex];
    return {
      kind: 'period',
      label: period.label,
      startTime: period.startTime,
      endTime: period.endTime,
    };
  });

  const pdfRows: FacultyPdfRow[] = [];

  const headerCellsHtml = columns
    .map((col) => {
      if (col.kind === 'break') {
        return `<th style="padding:8px 6px;border:1px solid #cbd5e1;background:#e2e8f0;color:#475569;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;text-align:center;">${escapeHtml(
          col.label
        )}</th>`;
      }
      const period = state.settings.periods[col.periodIndex];
      return `<th style="padding:8px 6px;border:1px solid #cbd5e1;background:#f1f5f9;color:#0f172a;font-size:11px;font-weight:700;text-align:center;min-width:96px;">
        <div>${escapeHtml(period.label)}</div>
        <div style="font-size:10px;font-weight:400;color:#64748b;margin-top:2px;">${escapeHtml(
          period.startTime
        )}–${escapeHtml(period.endTime)}</div>
      </th>`;
    })
    .join('');

  const bodyRowsHtml = state.settings.days
    .map((day, dayIdx) => {
      const pdfCells: FacultyPdfCell[] = [];

      const cellsHtml = columns
        .map((col) => {
          if (col.kind === 'break') {
            pdfCells.push({ kind: 'break', label: col.label });
            if (dayIdx > 0) return '';
            return `<td rowspan="${state.settings.days.length}" style="padding:6px 4px;border:1px solid #cbd5e1;background:#f8fafc;color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;text-align:center;vertical-align:middle;width:28px;">${escapeHtml(
              col.label
            )}</td>`;
          }

          const pIdx = col.periodIndex;
          const cellEntries = entries.filter(
            (e) => e.day === day && e.periodIndex === pIdx
          );

          if (cellEntries.length === 0) {
            pdfCells.push({ kind: 'empty' });
            return `<td style="padding:8px 6px;border:1px solid #cbd5e1;text-align:center;color:#94a3b8;font-size:12px;">—</td>`;
          }

          if (cellEntries.length === 1) {
            const entry = cellEntries[0];
            const mergeInfo = getMergeInfo(state, entries, day, entry);
            if (mergeInfo.skipRender) {
              pdfCells.push({ kind: 'skip' });
              return '';
            }

            const sub = subjectMap.get(entry.subjectId);
            const sec = sectionMap.get(entry.sectionId);
            const roomLabel =
              entry.roomId === OWN_CLASSROOM_ID
                ? 'Own Class'
                : roomMap.get(entry.roomId)?.name ?? entry.roomId;
            const spanLabel =
              entry.span > 1
                ? `${entry.span}h ${sub?.type === 'integrated' ? 'Integrated' : 'Practical'}`
                : undefined;
            const spanBadge = spanLabel ? ` • ${spanLabel}` : '';

            pdfCells.push({
              kind: 'class',
              colSpan: mergeInfo.mergeCount,
              subjectName: sub?.name ?? sub?.shortName ?? entry.subjectId,
              subjectCode: sub?.code ?? '',
              spanBadge: spanLabel,
              sectionLabel: sec?.label ?? entry.sectionId,
              roomLabel,
            });

            return `<td colspan="${mergeInfo.mergeCount}" style="padding:8px 7px;border:1px solid #c7d2fe;background:#eef2ff;vertical-align:top;">
              <div style="font-size:11px;font-weight:700;color:#1e1b4b;line-height:1.25;">${escapeHtml(
                sub?.name ?? sub?.shortName ?? entry.subjectId
              )}</div>
              <div style="font-size:10px;color:#4338ca;margin-top:2px;">${escapeHtml(
                sub?.code ?? ''
              )}${escapeHtml(spanBadge)}</div>
              <div style="font-size:10px;color:#334155;margin-top:4px;font-weight:600;">${escapeHtml(
                sec?.label ?? entry.sectionId
              )}</div>
              <div style="font-size:10px;color:#475569;margin-top:2px;">Room: ${escapeHtml(
                roomLabel
              )}</div>
            </td>`;
          }

          pdfCells.push({
            kind: 'multi',
            items: cellEntries.map((entry) => {
              const sub = subjectMap.get(entry.subjectId);
              const sec = sectionMap.get(entry.sectionId);
              const roomLabel =
                entry.roomId === OWN_CLASSROOM_ID
                  ? 'Own Class'
                  : roomMap.get(entry.roomId)?.name ?? entry.roomId;
              return {
                subjectName: sub?.name ?? entry.subjectId,
                subjectCode: sub?.code ?? '',
                sectionLabel: sec?.label ?? entry.sectionId,
                roomLabel,
              };
            }),
          });

          const multiHtml = cellEntries
            .map((entry) => {
              const sub = subjectMap.get(entry.subjectId);
              const sec = sectionMap.get(entry.sectionId);
              const roomLabel =
                entry.roomId === OWN_CLASSROOM_ID
                  ? 'Own Class'
                  : roomMap.get(entry.roomId)?.name ?? entry.roomId;
              return `<div style="margin-bottom:4px;padding:3px 4px;background:#ffffff;border:1px solid #fecaca;border-radius:4px;">
                <div style="font-size:10px;font-weight:700;color:#991b1b;">${escapeHtml(
                  sub?.name ?? entry.subjectId
                )} (${escapeHtml(sub?.code ?? '')})</div>
                <div style="font-size:10px;color:#7f1d1d;">${escapeHtml(
                  sec?.label ?? entry.sectionId
                )} • ${escapeHtml(roomLabel)}</div>
              </div>`;
            })
            .join('');

          return `<td style="padding:6px;border:1px solid #f87171;background:#fef2f2;vertical-align:top;">${multiHtml}</td>`;
        })
        .join('');

      pdfRows.push({ day, cells: pdfCells });

      return `<tr>
        <th style="padding:8px 8px;border:1px solid #cbd5e1;background:#f1f5f9;color:#0f172a;font-size:11px;font-weight:700;text-transform:uppercase;text-align:left;white-space:nowrap;">${escapeHtml(
          day
        )}</th>
        ${cellsHtml}
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:16px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:960px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#4f46e5;color:#ffffff;padding:18px 22px;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;opacity:0.9;">Faculty Timetable</div>
        <h1 style="margin:4px 0 0;font-size:18px;font-weight:700;">${escapeHtml(collegeTitle)}</h1>
      </div>
      <div style="padding:18px 22px;">
        <div style="margin-bottom:14px;font-size:13px;line-height:1.5;color:#334155;">
          <div><strong>Faculty:</strong> ${escapeHtml(faculty.name)} (${escapeHtml(
            faculty.code
          )})</div>
          <div><strong>Department:</strong> ${escapeHtml(faculty.department)}</div>
          <div><strong>Total Weekly Periods:</strong> ${totalPeriods}</div>
          <div style="margin-top:6px;color:#4338ca;font-size:12px;"><strong>Attached PDF:</strong> ${escapeHtml(
            pdfFilename
          )} (printable Landscape A4 copy)</div>
        </div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;text-align:left;">
            <thead>
              <tr>
                <th style="padding:8px 8px;border:1px solid #cbd5e1;background:#f1f5f9;color:#0f172a;font-size:11px;font-weight:700;text-transform:uppercase;text-align:left;">Day</th>
                ${headerCellsHtml}
              </tr>
            </thead>
            <tbody>
              ${bodyRowsHtml}
            </tbody>
          </table>
        </div>
        <p style="margin:14px 0 0;font-size:11px;color:#64748b;">
          Generated by TimeTableGenerater — College Timetable Generator.
        </p>
      </div>
    </div>
  </body>
</html>`;

  const textLines: string[] = [
    collegeTitle,
    `Faculty Timetable: ${faculty.name} (${faculty.code})`,
    `Department: ${faculty.department}`,
    `Total Weekly Periods: ${totalPeriods}`,
    `Attached PDF: ${pdfFilename}`,
    '',
  ];

  for (const day of state.settings.days) {
    textLines.push(`${day}:`);
    for (const period of state.settings.periods) {
      const cellEntries = entries.filter(
        (e) => e.day === day && e.periodIndex === period.index
      );
      if (cellEntries.length === 0) {
        textLines.push(`  ${period.label} (${period.startTime}-${period.endTime}): Free`);
      } else {
        const desc = cellEntries
          .map((e) => {
            const sub = subjectMap.get(e.subjectId);
            const sec = sectionMap.get(e.sectionId)?.label ?? e.sectionId;
            const roomLabel =
              e.roomId === OWN_CLASSROOM_ID
                ? 'Own Class'
                : roomMap.get(e.roomId)?.name ?? e.roomId;
            return `${sub?.name ?? e.subjectId} (${sub?.code ?? ''}) - ${sec} [${roomLabel}]`;
          })
          .join(' | ');
        textLines.push(`  ${period.label} (${period.startTime}-${period.endTime}): ${desc}`);
      }
    }
    textLines.push('');
  }

  return {
    to: email,
    facultyId: faculty.id,
    facultyName: faculty.name,
    facultyCode: faculty.code,
    subject: `${collegeName} — Faculty Timetable (${faculty.code} - ${faculty.name})`,
    html,
    text: textLines.join('\n').trim(),
    pdfData: {
      filename: pdfFilename,
      collegeTitle,
      facultyName: faculty.name,
      facultyCode: faculty.code,
      department: faculty.department,
      totalPeriods,
      columns: pdfColumns,
      rows: pdfRows,
    },
  };
}
