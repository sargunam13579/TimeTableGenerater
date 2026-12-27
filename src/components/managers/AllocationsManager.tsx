import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  ClassSection,
  CourseAllocation,
  Faculty,
  Room,
  Subject,
} from '../../types/timetable';
import { getSubjectPeriodSplit } from '../../engine/solver';
import { SUBJECT_COLOR_MAP } from '../../utils/colors';

interface AllocationsManagerProps {
  allocations: CourseAllocation[];
  sections: ClassSection[];
  subjects: Subject[];
  faculty: Faculty[];
  rooms: Room[];
  onChange: (allocations: CourseAllocation[]) => void;
}

export const AllocationsManager: React.FC<AllocationsManagerProps> = ({
  allocations,
  sections,
  subjects,
  faculty,
  rooms,
  onChange,
}) => {
  const [sectionId, setSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [preferredRoomId, setPreferredRoomId] = useState('');
  const [filterSection, setFilterSection] = useState<string>('all');

  const sectionMap = new Map(sections.map((s) => [s.id, s]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const facultyMap = new Map(faculty.map((f) => [f.id, f]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const selectedSubject = subjectId ? subjectMap.get(subjectId) : undefined;
  const selectedSplit = selectedSubject ? getSubjectPeriodSplit(selectedSubject) : null;
  const isPractical = selectedSubject?.type === 'lab';
  const isIntegrated = selectedSubject?.type === 'integrated';
  const isTheory = Boolean(selectedSubject) && !isPractical && !isIntegrated;
  const requiresRoom = isPractical || (isIntegrated && (selectedSplit?.roomHours ?? 0) > 0);

  const formatCourseType = (t: Subject['type']) => {
    if (t === 'lab') return 'PRACTICAL';
    if (t === 'integrated') return 'INTEGRATED';
    return 'THEORY';
  };

  const handleSubjectSelect = (nextSubId: string) => {
    setSubjectId(nextSubId);
    const sub = subjectMap.get(nextSubId);
    if (sub) {
      if (sub.type !== 'lab' && sub.type !== 'integrated') {
        setPreferredRoomId('');
      }
      if (sub.facultyIds && sub.facultyIds.length > 0 && !sub.facultyIds.includes(facultyId)) {
        setFacultyId(sub.facultyIds[0]);
      } else {
        const matchedFaculty = faculty.find((f) => f.subjectIds?.includes(nextSubId));
        if (matchedFaculty) {
          setFacultyId(matchedFaculty.id);
        }
      }
    } else {
      setPreferredRoomId('');
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionId || !subjectId || !facultyId) return;
    if (requiresRoom && !preferredRoomId) return;
    const sub = subjectMap.get(subjectId);
    onChange([
      ...allocations,
      {
        id: `al-${Date.now()}`,
        sectionId,
        subjectId,
        facultyId,
        roomTypeRequired: sub?.type === 'lab' ? 'lab' : 'lecture',
        preferredRoomId: isTheory ? undefined : preferredRoomId || undefined,
      },
    ]);
  };

  const visibleAllocations =
    filterSection === 'all'
      ? allocations
      : allocations.filter((a) => a.sectionId === filterSection);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Course Allocations</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            THEORY classes stay in their Own Classroom, PRACTICAL classes require a room/lab, and INTEGRATED classes can use Own Classroom or an optional room/lab.
          </p>
        </div>
        <select
          value={filterSection}
          onChange={(e) => setFilterSection(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="all">All Sections ({allocations.length})</option>
          {sections.map((sec) => (
            <option key={sec.id} value={sec.id}>
              {sec.label}
            </option>
          ))}
        </select>
      </div>

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Section
          </label>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">Select section</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Subject
          </label>
          <select
            value={subjectId}
            onChange={(e) => handleSubjectSelect(e.target.value)}
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">Select subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} • {s.shortName}
                {s.department ? ` [${s.department}]` : ''} ({s.hoursPerWeek}p)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Faculty
          </label>
          <select
            value={facultyId}
            onChange={(e) => setFacultyId(e.target.value)}
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">Select faculty</option>
            {faculty.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.code})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Room / Venue{' '}
            {isTheory && (
              <span className="text-[11px] font-normal text-slate-400">(Not required)</span>
            )}
            {isPractical && (
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                (Required)
              </span>
            )}
            {isIntegrated && (selectedSplit?.roomHours ?? 0) > 0 && (
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                (Required for room hrs)
              </span>
            )}
            {isIntegrated && (selectedSplit?.roomHours ?? 0) === 0 && (
              <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
            )}
          </label>
          <select
            value={isTheory ? '' : preferredRoomId}
            onChange={(e) => setPreferredRoomId(e.target.value)}
            disabled={isTheory}
            required={requiresRoom}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {isTheory ? (
              <option value="">Own Classroom (No room needed)</option>
            ) : requiresRoom ? (
              <option value="">
                {rooms.length === 0
                  ? 'Add room in Rooms & Labs first'
                  : 'Select room / lab (Required)'}
              </option>
            ) : (
              <option value="">Own Classroom (Optional)</option>
            )}
            {!isTheory &&
              rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={requiresRoom && !preferredRoomId}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            Assign
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Section</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Faculty</th>
              <th className="px-4 py-3">Room / Venue</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {visibleAllocations.map((alloc) => {
              const sec = sectionMap.get(alloc.sectionId);
              const sub = subjectMap.get(alloc.subjectId);
              const fac = facultyMap.get(alloc.facultyId);
              const sharedRoom = alloc.preferredRoomId ? roomMap.get(alloc.preferredRoomId) : null;
              const palette = sub ? SUBJECT_COLOR_MAP[sub.color] : SUBJECT_COLOR_MAP.indigo;

              return (
                <tr key={alloc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {sec?.label ?? 'Missing Section'}
                  </td>
                  <td className="px-4 py-3">
                    {sub ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${palette.badge}`}>
                          {(() => {
                            const split = getSubjectPeriodSplit(sub);
                            if (
                              sub.type === 'integrated' &&
                              split.classHours > 0 &&
                              split.roomHours > 0
                            ) {
                              return `${sub.shortName} • ${split.classHours}p class + ${split.roomHours}p room`;
                            }
                            return `${sub.shortName} • ${sub.hoursPerWeek}p/wk`;
                          })()}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {formatCourseType(sub.type)}
                        </span>
                      </div>
                    ) : (
                      'Missing Subject'
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {fac ? `${fac.name} (${fac.code})` : 'Missing Faculty'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {(() => {
                      const split = sub ? getSubjectPeriodSplit(sub) : null;
                      if (sub?.type === 'lab') {
                        return sharedRoom ? (
                          <span className="rounded-md bg-cyan-50 px-2 py-0.5 font-medium text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200">
                            {sharedRoom.name}
                          </span>
                        ) : (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            Room Required
                          </span>
                        );
                      }
                      if (sub?.type === 'integrated') {
                        if (split && split.classHours > 0 && split.roomHours > 0) {
                          return sharedRoom ? (
                            <span className="rounded-md bg-cyan-50 px-2 py-0.5 font-medium text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200">
                              {sharedRoom.name} + Own Class
                            </span>
                          ) : (
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                              Room Required
                            </span>
                          );
                        }
                        return sharedRoom ? (
                          <span className="rounded-md bg-cyan-50 px-2 py-0.5 font-medium text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200">
                            {sharedRoom.name}
                          </span>
                        ) : (
                          <span className="text-slate-400">Own Classroom (Optional)</span>
                        );
                      }
                      return <span className="text-slate-400">Own Classroom</span>;
                    })()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => onChange(allocations.filter((a) => a.id !== alloc.id))}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibleAllocations.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                  No course allocations yet. Assign a section, subject, and faculty above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
