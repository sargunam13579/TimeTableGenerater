import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  ClassSection,
  Faculty,
  SemesterOption,
  Subject,
  SubjectType,
} from '../../types/timetable';
import { getSubjectPeriodSplit } from '../../engine/solver';
import { COLOR_OPTIONS, SUBJECT_COLOR_MAP } from '../../utils/colors';

type SubjectSearchField =
  | 'code'
  | 'name'
  | 'department'
  | 'credits'
  | 'semester'
  | 'facultyCode'
  | 'type';

const SEMESTER_OPTIONS: SemesterOption[] = [
  '1st Sem',
  '2nd Sem',
  '3rd Sem',
  '4th Sem',
  '5th Sem',
  '6th Sem',
  '7th Sem',
  '8th Sem',
];

function normalizeSemester(val?: string): SemesterOption {
  if (SEMESTER_OPTIONS.includes(val as SemesterOption)) {
    return val as SemesterOption;
  }
  if (val === 'even') return '2nd Sem';
  return '1st Sem';
}

interface SubjectsManagerProps {
  subjects: Subject[];
  faculty: Faculty[];
  sections: ClassSection[];
  onChange: (subjects: Subject[]) => void;
}

interface SubjectEditDraft {
  id: string;
  code: string;
  name: string;
  department: string;
  credits: string;
  semester: SemesterOption;
  facultyIds: string[];
  type: SubjectType;
  hoursPerWeek: string;
  continuousPeriods: string;
  roomHoursPerWeek: string;
  continuousRoomPeriods: string;
}

const SUBJECT_TYPE_LABELS: Record<SubjectType, string> = {
  theory: 'THEORY',
  lab: 'PRACTICAL',
  elective: 'THEORY',
  integrated: 'INTEGRATED',
  library: 'THEORY',
};

interface FacultyMultiPickerProps {
  allFaculty: Faculty[];
  selectedDepartment: string;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  compact?: boolean;
}

const FacultyMultiPicker: React.FC<FacultyMultiPickerProps> = ({
  allFaculty,
  selectedDepartment,
  selectedIds,
  onChange,
  compact = false,
}) => {
  const facultyMap = new Map(allFaculty.map((f) => [f.id, f]));
  const normalizedDept = selectedDepartment.trim().toUpperCase();
  const deptFaculty = normalizedDept
    ? allFaculty.filter((f) => f.department.trim().toUpperCase() === normalizedDept)
    : [];
  const available = deptFaculty.filter((f) => !selectedIds.includes(f.id));

  const addFaculty = (id: string) => {
    if (!id || selectedIds.includes(id)) return;
    onChange([...selectedIds, id]);
  };

  const removeFaculty = (id: string) => {
    onChange(selectedIds.filter((sid) => sid !== id));
  };

  return (
    <div className="space-y-1.5">
      <select
        value=""
        onChange={(e) => addFaculty(e.target.value)}
        disabled={!normalizedDept || deptFaculty.length === 0 || available.length === 0}
        className={`w-full rounded-lg border border-slate-200 bg-slate-50 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white ${
          compact ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm'
        }`}
      >
        <option value="">
          {!normalizedDept
            ? 'Select department first'
            : deptFaculty.length === 0
            ? `No faculty in ${normalizedDept}`
            : available.length === 0
            ? 'All dept faculty selected'
            : selectedIds.length === 0
            ? 'Select faculty...'
            : '+ Add another faculty...'}
        </option>
        {available.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name} ({f.code})
          </option>
        ))}
      </select>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selectedIds.map((id) => {
            const fac = facultyMap.get(id);
            if (!fac) return null;
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
              >
                <span>
                  {fac.name} ({fac.code})
                </span>
                <button
                  type="button"
                  onClick={() => removeFaculty(id)}
                  title="Remove faculty"
                  className="rounded text-indigo-500 hover:text-rose-600 dark:text-indigo-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const SubjectsManager: React.FC<SubjectsManagerProps> = ({
  subjects,
  faculty,
  sections,
  onChange,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [credits, setCredits] = useState('');
  const [semester, setSemester] = useState<SemesterOption>('1st Sem');
  const [facultyIds, setFacultyIds] = useState<string[]>([]);
  const [type, setType] = useState<SubjectType>('theory');
  const [hoursPerWeek, setHoursPerWeek] = useState('');
  const [continuousPeriods, setContinuousPeriods] = useState<string>('');
  const [roomHoursPerWeek, setRoomHoursPerWeek] = useState('');
  const [continuousRoomPeriods, setContinuousRoomPeriods] = useState<string>('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<SubjectEditDraft | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchField, setSearchField] = useState<SubjectSearchField>('code');
  const [searchQuery, setSearchQuery] = useState('');

  const facultyMap = useMemo(
    () => new Map(faculty.map((f) => [f.id, f])),
    [faculty]
  );

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const sec of sections) {
      if (sec.department.trim()) set.add(sec.department.trim().toUpperCase());
    }
    for (const fac of faculty) {
      if (fac.department.trim()) set.add(fac.department.trim().toUpperCase());
    }
    for (const sub of subjects) {
      if (sub.department?.trim()) set.add(sub.department.trim().toUpperCase());
    }
    return Array.from(set).sort();
  }, [sections, faculty, subjects]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subjects;

    return subjects.filter((sub) => {
      if (searchField === 'code') {
        return sub.code.toLowerCase().includes(q);
      }
      if (searchField === 'name') {
        return sub.name.toLowerCase().includes(q);
      }
      if (searchField === 'department') {
        return (sub.department ?? '').toLowerCase().includes(q);
      }
      if (searchField === 'credits') {
        return sub.credits !== undefined && String(sub.credits).toLowerCase().includes(q);
      }
      if (searchField === 'semester') {
        return normalizeSemester(sub.semester).toLowerCase().includes(q);
      }
      if (searchField === 'facultyCode') {
        return (sub.facultyIds ?? []).some((id) => {
          const fac = facultyMap.get(id);
          return fac ? fac.code.toLowerCase().includes(q) : false;
        });
      }
      const label = SUBJECT_TYPE_LABELS[sub.type] ?? sub.type;
      return (
        sub.type.toLowerCase().includes(q) || label.toLowerCase().includes(q)
      );
    });
  }, [subjects, searchField, searchQuery, facultyMap]);

  const searchPlaceholder: Record<SubjectSearchField, string> = {
    code: 'Search by subject code (e.g. CS3401)...',
    name: 'Search by course name...',
    department: 'Search by department (e.g. Information Technology)...',
    credits: 'Search by credits (e.g. 3, 4)...',
    semester: 'Search by semester (e.g. 1st Sem, 3rd)...',
    facultyCode: 'Search by faculty code (e.g. FAC01)...',
    type: 'Search by course type (THEORY, PRACTICAL, INTEGRATED)...',
  };

  const handleDepartmentChange = (nextDept: string) => {
    setDepartment(nextDept);
    const normalized = nextDept.trim().toUpperCase();
    setFacultyIds((prev) =>
      prev.filter((id) => facultyMap.get(id)?.department.trim().toUpperCase() === normalized)
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode || !name.trim()) return;

    const classHrs = Number(hoursPerWeek) || 0;
    const roomHrs = Number(roomHoursPerWeek) || 0;

    let totalHours = 0;
    let savedContinuousPeriods: number | null = null;
    let savedRoomHours: number | undefined = undefined;
    let savedContinuousRoomPeriods: number | null | undefined = undefined;
    let effectiveSpan = 1;

    if (type === 'lab') {
      if (roomHrs < 1) {
        setErrorMsg('Please enter Room / Week (at least 1) for a PRACTICAL course.');
        return;
      }
      const parsedRoomCont =
        continuousRoomPeriods === '' ? null : Number(continuousRoomPeriods);
      effectiveSpan = parsedRoomCont
        ? Math.max(1, Math.min(parsedRoomCont, roomHrs))
        : 1;
      totalHours = roomHrs;
      savedContinuousPeriods = null;
      savedRoomHours = roomHrs;
      savedContinuousRoomPeriods = parsedRoomCont;
    } else if (type === 'integrated') {
      if (classHrs < 0 || roomHrs < 0 || classHrs + roomHrs < 1) {
        setErrorMsg(
          'Please enter at least 1 total period across Period / Week or Room / Week for an INTEGRATED course.'
        );
        return;
      }
      const parsedClassCont =
        continuousPeriods === '' ? null : Number(continuousPeriods);
      const parsedRoomCont =
        continuousRoomPeriods === '' ? null : Number(continuousRoomPeriods);
      effectiveSpan = parsedClassCont
        ? Math.max(1, Math.min(parsedClassCont, Math.max(1, classHrs)))
        : 1;
      totalHours = classHrs + roomHrs;
      savedContinuousPeriods = parsedClassCont;
      savedRoomHours = roomHrs;
      savedContinuousRoomPeriods = parsedRoomCont;
    } else {
      if (classHrs < 1) {
        setErrorMsg('Please enter Period / Week (at least 1) for a THEORY course.');
        return;
      }
      const parsedClassCont =
        continuousPeriods === '' ? null : Number(continuousPeriods);
      effectiveSpan = parsedClassCont
        ? Math.max(1, Math.min(parsedClassCont, classHrs))
        : 1;
      totalHours = classHrs;
      savedContinuousPeriods = parsedClassCont;
    }

    const normalizedDept = department.trim().toUpperCase();
    const duplicate = subjects.some(
      (s) =>
        s.code.trim().toUpperCase() === normalizedCode &&
        (s.department ?? '').trim().toUpperCase() === normalizedDept
    );
    if (duplicate) {
      setErrorMsg(
        normalizedDept
          ? `Subject code "${normalizedCode}" already exists in ${normalizedDept}.`
          : `Subject code "${normalizedCode}" already exists.`
      );
      return;
    }
    setErrorMsg(null);

    const parsedCredits = credits === '' ? undefined : Math.max(0, Number(credits));
    const autoColor = COLOR_OPTIONS[subjects.length % COLOR_OPTIONS.length];

    onChange([
      ...subjects,
      {
        id: `sub-${Date.now()}`,
        code: normalizedCode,
        name: name.trim(),
        shortName: name.trim(),
        department: department.trim() ? department.trim().toUpperCase() : undefined,
        credits: parsedCredits,
        semester,
        facultyIds,
        type,
        hoursPerWeek: totalHours,
        consecutiveHours: effectiveSpan,
        continuousPeriods: savedContinuousPeriods,
        roomHoursPerWeek: savedRoomHours,
        continuousRoomPeriods: savedContinuousRoomPeriods,
        color: autoColor,
      },
    ]);
    setCode('');
    setName('');
    setCredits('');
    setSemester('1st Sem');
    setFacultyIds([]);
    setHoursPerWeek('');
    setContinuousPeriods('');
    setRoomHoursPerWeek('');
    setContinuousRoomPeriods('');
  };

  const startEdit = (sub: Subject) => {
    setErrorMsg(null);
    const normalizedType: SubjectType =
      sub.type === 'lab' || sub.type === 'integrated' ? sub.type : 'theory';
    const split = getSubjectPeriodSplit(sub);
    setEditingId(sub.id);
    setEditDraft({
      id: sub.id,
      code: sub.code,
      name: sub.name,
      department: sub.department ?? '',
      credits: sub.credits !== undefined ? String(sub.credits) : '',
      semester: normalizeSemester(sub.semester),
      facultyIds: sub.facultyIds ?? [],
      type: normalizedType,
      hoursPerWeek: split.classHours > 0 ? String(split.classHours) : '',
      continuousPeriods:
        split.classContinuous !== null ? String(split.classContinuous) : '',
      roomHoursPerWeek: split.roomHours > 0 ? String(split.roomHours) : '',
      continuousRoomPeriods:
        split.roomContinuous !== null ? String(split.roomContinuous) : '',
    });
  };

  const cancelEdit = () => {
    setErrorMsg(null);
    setEditingId(null);
    setEditDraft(null);
  };

  const saveEdit = () => {
    if (!editDraft) return;
    const normalizedCode = editDraft.code.trim().toUpperCase();
    if (!normalizedCode || !editDraft.name.trim()) return;

    const classHrs = Number(editDraft.hoursPerWeek) || 0;
    const roomHrs = Number(editDraft.roomHoursPerWeek) || 0;

    let totalHours = 0;
    let savedContinuousPeriods: number | null = null;
    let savedRoomHours: number | undefined = undefined;
    let savedContinuousRoomPeriods: number | null | undefined = undefined;
    let effectiveSpan = 1;

    if (editDraft.type === 'lab') {
      if (roomHrs < 1) {
        setErrorMsg('Please enter Room / Week (at least 1) for a PRACTICAL course.');
        return;
      }
      const parsedRoomCont =
        editDraft.continuousRoomPeriods === ''
          ? null
          : Number(editDraft.continuousRoomPeriods);
      effectiveSpan = parsedRoomCont
        ? Math.max(1, Math.min(parsedRoomCont, roomHrs))
        : 1;
      totalHours = roomHrs;
      savedContinuousPeriods = null;
      savedRoomHours = roomHrs;
      savedContinuousRoomPeriods = parsedRoomCont;
    } else if (editDraft.type === 'integrated') {
      if (classHrs < 0 || roomHrs < 0 || classHrs + roomHrs < 1) {
        setErrorMsg(
          'Please enter at least 1 total period across Period / Week or Room / Week for an INTEGRATED course.'
        );
        return;
      }
      const parsedClassCont =
        editDraft.continuousPeriods === ''
          ? null
          : Number(editDraft.continuousPeriods);
      const parsedRoomCont =
        editDraft.continuousRoomPeriods === ''
          ? null
          : Number(editDraft.continuousRoomPeriods);
      effectiveSpan = parsedClassCont
        ? Math.max(1, Math.min(parsedClassCont, Math.max(1, classHrs)))
        : 1;
      totalHours = classHrs + roomHrs;
      savedContinuousPeriods = parsedClassCont;
      savedRoomHours = roomHrs;
      savedContinuousRoomPeriods = parsedRoomCont;
    } else {
      if (classHrs < 1) {
        setErrorMsg('Please enter Period / Week (at least 1) for a THEORY course.');
        return;
      }
      const parsedClassCont =
        editDraft.continuousPeriods === ''
          ? null
          : Number(editDraft.continuousPeriods);
      effectiveSpan = parsedClassCont
        ? Math.max(1, Math.min(parsedClassCont, classHrs))
        : 1;
      totalHours = classHrs;
      savedContinuousPeriods = parsedClassCont;
    }

    const normalizedDept = editDraft.department.trim().toUpperCase();
    const duplicate = subjects.some(
      (s) =>
        s.id !== editDraft.id &&
        s.code.trim().toUpperCase() === normalizedCode &&
        (s.department ?? '').trim().toUpperCase() === normalizedDept
    );
    if (duplicate) {
      setErrorMsg(
        normalizedDept
          ? `Subject code "${normalizedCode}" already exists in ${normalizedDept}.`
          : `Subject code "${normalizedCode}" already exists.`
      );
      return;
    }
    setErrorMsg(null);

    const parsedCredits =
      editDraft.credits === '' ? undefined : Math.max(0, Number(editDraft.credits));

    onChange(
      subjects.map((sub) =>
        sub.id === editDraft.id
          ? {
              ...sub,
              code: normalizedCode,
              name: editDraft.name.trim(),
              shortName: editDraft.name.trim(),
              department: editDraft.department.trim()
                ? editDraft.department.trim().toUpperCase()
                : undefined,
              credits: parsedCredits,
              semester: editDraft.semester,
              facultyIds: editDraft.facultyIds,
              type: editDraft.type,
              hoursPerWeek: totalHours,
              consecutiveHours: effectiveSpan,
              continuousPeriods: savedContinuousPeriods,
              roomHoursPerWeek: savedRoomHours,
              continuousRoomPeriods: savedContinuousRoomPeriods,
            }
          : sub
      )
    );
    cancelEdit();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Subjects & Labs</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Configure courses by department, credits, semester, assigned department faculty, and periods (THEORY, PRACTICAL, INTEGRATED).
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Subject Code
          </label>
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="CS3401"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Course Name
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Cloud Computing"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Department
          </label>
          <select
            value={department}
            onChange={(e) => handleDepartmentChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">
              {departmentOptions.length === 0
                ? 'Add dept in Dept & Sections'
                : 'Select department'}
            </option>
            {departmentOptions.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Credits
          </label>
          <input
            type="number"
            min={0}
            max={20}
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            placeholder="3"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Sem
          </label>
          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value as SemesterOption)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {SEMESTER_OPTIONS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Faculty (1 or more)
          </label>
          <FacultyMultiPicker
            allFaculty={faculty}
            selectedDepartment={department}
            selectedIds={facultyIds}
            onChange={setFacultyIds}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Course Type
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as SubjectType)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="theory">THEORY</option>
            <option value="lab">PRACTICAL</option>
            <option value="integrated">INTEGRATED</option>
          </select>
        </div>

        {(type === 'theory' || type === 'integrated') && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Period / Week
              </label>
              <input
                type="number"
                min={type === 'integrated' ? 0 : 1}
                max={12}
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(e.target.value)}
                placeholder={type === 'integrated' ? '3' : '4'}
                required={type === 'theory'}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Continuous Period / Day
              </label>
              <select
                value={continuousPeriods}
                onChange={(e) => setContinuousPeriods(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">None</option>
                <option value="1">1 Period</option>
                <option value="2">2 Periods</option>
                <option value="3">3 Periods</option>
                <option value="4">4 Periods</option>
              </select>
            </div>
          </>
        )}

        {(type === 'lab' || type === 'integrated') && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Room / Week
              </label>
              <input
                type="number"
                min={type === 'integrated' ? 0 : 1}
                max={12}
                value={roomHoursPerWeek}
                onChange={(e) => setRoomHoursPerWeek(e.target.value)}
                placeholder={type === 'integrated' ? '2' : '3'}
                required={type === 'lab'}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Continuous Room / Day
              </label>
              <select
                value={continuousRoomPeriods}
                onChange={(e) => setContinuousRoomPeriods(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">None</option>
                <option value="1">1 Period</option>
                <option value="2">2 Periods</option>
                <option value="3">3 Periods</option>
                <option value="4">4 Periods</option>
              </select>
            </div>
          </>
        )}

        <div className="flex items-end">
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Search Bar + Search by Dropdown */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder[searchField]}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-8 pl-9 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              title="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Search by:
          </span>
          <select
            value={searchField}
            onChange={(e) => setSearchField(e.target.value as SubjectSearchField)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="code" className="bg-white text-slate-800 dark:bg-slate-800 dark:text-white">
              Subject Code
            </option>
            <option value="name" className="bg-white text-slate-800 dark:bg-slate-800 dark:text-white">
              Course Name
            </option>
            <option value="department" className="bg-white text-slate-800 dark:bg-slate-800 dark:text-white">
              Department
            </option>
            <option value="credits" className="bg-white text-slate-800 dark:bg-slate-800 dark:text-white">
              Credits
            </option>
            <option value="semester" className="bg-white text-slate-800 dark:bg-slate-800 dark:text-white">
              Sem
            </option>
            <option value="facultyCode" className="bg-white text-slate-800 dark:bg-slate-800 dark:text-white">
              Faculty Code
            </option>
            <option value="type" className="bg-white text-slate-800 dark:bg-slate-800 dark:text-white">
              Course Type
            </option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Subject Code</th>
              <th className="px-4 py-3">Course Name</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Credits</th>
              <th className="px-4 py-3">Sem</th>
              <th className="px-4 py-3">Faculty</th>
              <th className="px-4 py-3">Course Type</th>
              <th className="px-4 py-3">Period / Week</th>
              <th className="px-4 py-3">Continuous / Day</th>
              <th className="px-4 py-3">Room / Week</th>
              <th className="px-4 py-3">Continuous Room / Day</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredSubjects.map((sub) => {
              const palette = SUBJECT_COLOR_MAP[sub.color];
              const isEditing = editingId === sub.id && editDraft !== null;
              const assignedFaculty = (sub.facultyIds ?? [])
                .map((id) => facultyMap.get(id))
                .filter((f): f is Faculty => Boolean(f));

              return (
                <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-200">
                    {isEditing ? (
                      <input
                        value={editDraft.code}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, code: e.target.value })
                        }
                        className="w-28 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${palette.dot}`} />
                        <span>{sub.code}</span>
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {isEditing ? (
                      <input
                        value={editDraft.name}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, name: e.target.value })
                        }
                        className="w-full min-w-[150px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    ) : (
                      sub.name
                    )}
                  </td>

                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      <select
                        value={editDraft.department}
                        onChange={(e) => {
                          const nextDept = e.target.value;
                          const norm = nextDept.trim().toUpperCase();
                          setEditDraft({
                            ...editDraft,
                            department: nextDept,
                            facultyIds: editDraft.facultyIds.filter(
                              (id) =>
                                facultyMap.get(id)?.department.trim().toUpperCase() === norm
                            ),
                          });
                        }}
                        className="max-w-[170px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        <option value="">Select department</option>
                        {editDraft.department &&
                          !departmentOptions.includes(editDraft.department.toUpperCase()) && (
                            <option value={editDraft.department}>
                              {editDraft.department}
                            </option>
                          )}
                        {departmentOptions.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    ) : sub.department ? (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {sub.department}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={editDraft.credits}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, credits: e.target.value })
                        }
                        className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    ) : sub.credits !== undefined ? (
                      sub.credits
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {isEditing ? (
                      <select
                        value={editDraft.semester}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            semester: e.target.value as SemesterOption,
                          })
                        }
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        {SEMESTER_OPTIONS.map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {normalizeSemester(sub.semester)}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {isEditing ? (
                      <div className="min-w-[190px]">
                        <FacultyMultiPicker
                          allFaculty={faculty}
                          selectedDepartment={editDraft.department}
                          selectedIds={editDraft.facultyIds}
                          onChange={(ids) =>
                            setEditDraft({ ...editDraft, facultyIds: ids })
                          }
                          compact
                        />
                      </div>
                    ) : assignedFaculty.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {assignedFaculty.map((f) => (
                          <span
                            key={f.id}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {f.name} ({f.code})
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {isEditing ? (
                      <select
                        value={editDraft.type}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            type: e.target.value as SubjectType,
                          })
                        }
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        <option value="theory">THEORY</option>
                        <option value="lab">PRACTICAL</option>
                        <option value="integrated">INTEGRATED</option>
                      </select>
                    ) : (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${palette.badge}`}>
                        {SUBJECT_TYPE_LABELS[sub.type] ?? sub.type}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      editDraft.type === 'theory' || editDraft.type === 'integrated' ? (
                        <input
                          type="number"
                          min={editDraft.type === 'integrated' ? 0 : 1}
                          max={12}
                          value={editDraft.hoursPerWeek}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, hoursPerWeek: e.target.value })
                          }
                          className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )
                    ) : (() => {
                      const split = getSubjectPeriodSplit(sub);
                      return split.classHours > 0 ? (
                        `${split.classHours} periods/wk`
                      ) : (
                        <span className="text-slate-400">—</span>
                      );
                    })()}
                  </td>

                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      editDraft.type === 'theory' || editDraft.type === 'integrated' ? (
                        <select
                          value={editDraft.continuousPeriods}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              continuousPeriods: e.target.value,
                            })
                          }
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                          <option value="">None</option>
                          <option value="1">1 Period</option>
                          <option value="2">2 Periods</option>
                          <option value="3">3 Periods</option>
                          <option value="4">4 Periods</option>
                        </select>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )
                    ) : (() => {
                      const split = getSubjectPeriodSplit(sub);
                      if (sub.type === 'lab') {
                        return <span className="text-slate-400">—</span>;
                      }
                      return split.classContinuous
                        ? `${split.classContinuous} ${
                            split.classContinuous === 1 ? 'Period' : 'Periods'
                          }`
                        : 'None';
                    })()}
                  </td>

                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      editDraft.type === 'lab' || editDraft.type === 'integrated' ? (
                        <input
                          type="number"
                          min={editDraft.type === 'integrated' ? 0 : 1}
                          max={12}
                          value={editDraft.roomHoursPerWeek}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              roomHoursPerWeek: e.target.value,
                            })
                          }
                          className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )
                    ) : (() => {
                      const split = getSubjectPeriodSplit(sub);
                      return split.roomHours > 0 ? (
                        `${split.roomHours} periods/wk`
                      ) : (
                        <span className="text-slate-400">—</span>
                      );
                    })()}
                  </td>

                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      editDraft.type === 'lab' || editDraft.type === 'integrated' ? (
                        <select
                          value={editDraft.continuousRoomPeriods}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              continuousRoomPeriods: e.target.value,
                            })
                          }
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                          <option value="">None</option>
                          <option value="1">1 Period</option>
                          <option value="2">2 Periods</option>
                          <option value="3">3 Periods</option>
                          <option value="4">4 Periods</option>
                        </select>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )
                    ) : (() => {
                      const split = getSubjectPeriodSplit(sub);
                      if (sub.type !== 'lab' && sub.type !== 'integrated') {
                        return <span className="text-slate-400">—</span>;
                      }
                      if (sub.type === 'integrated' && split.roomHours === 0) {
                        return <span className="text-slate-400">—</span>;
                      }
                      return split.roomContinuous
                        ? `${split.roomContinuous} ${
                            split.roomContinuous === 1 ? 'Period' : 'Periods'
                          }`
                        : 'None';
                    })()}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {isEditing ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Save changes"
                          onClick={saveEdit}
                          className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Cancel edit"
                          onClick={cancelEdit}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Edit subject"
                          onClick={() => startEdit(sub)}
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete subject"
                          onClick={() => onChange(subjects.filter((s) => s.id !== sub.id))}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {subjects.length === 0 && (
              <tr>
                <td colSpan={12} className="px-4 py-8 text-center text-sm text-slate-400">
                  No subjects or labs added yet. Add a subject above to begin.
                </td>
              </tr>
            )}
            {subjects.length > 0 && filteredSubjects.length === 0 && (
              <tr>
                <td colSpan={12} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No subjects matching &quot;{searchQuery}&quot;.{' '}
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Clear search
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
