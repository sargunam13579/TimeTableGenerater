import React, { useMemo, useState } from 'react';
import { CalendarOff, Check, Mail, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ClassSection, CollegeSettings, Faculty, Subject } from '../../types/timetable';
import { makeSlotKey } from '../../engine/solver';

type FacultySearchField = 'code' | 'name' | 'email' | 'department' | 'subjects';

interface FacultyManagerProps {
  faculty: Faculty[];
  subjects: Subject[];
  sections: ClassSection[];
  settings: CollegeSettings;
  onChange: (faculty: Faculty[]) => void;
}

interface FacultyEditDraft {
  id: string;
  code: string;
  name: string;
  email: string;
  department: string;
  subjectIds: string[];
  maxHoursPerDay: string;
  maxHoursPerWeek: string;
}

interface SubjectMultiPickerProps {
  allSubjects: Subject[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  compact?: boolean;
}

const SubjectMultiPicker: React.FC<SubjectMultiPickerProps> = ({
  allSubjects,
  selectedIds,
  onChange,
  compact = false,
}) => {
  const subjectMap = new Map(allSubjects.map((s) => [s.id, s]));
  const available = allSubjects.filter((s) => !selectedIds.includes(s.id));

  const addSubject = (id: string) => {
    if (!id || selectedIds.includes(id)) return;
    onChange([...selectedIds, id]);
  };

  const removeSubject = (id: string) => {
    onChange(selectedIds.filter((sid) => sid !== id));
  };

  return (
    <div className="space-y-1.5">
      <select
        value=""
        onChange={(e) => addSubject(e.target.value)}
        disabled={allSubjects.length === 0 || available.length === 0}
        className={`w-full rounded-lg border border-slate-200 bg-slate-50 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white ${
          compact ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm'
        }`}
      >
        <option value="">
          {allSubjects.length === 0
            ? 'No subjects added yet'
            : available.length === 0
            ? 'All subjects selected'
            : selectedIds.length === 0
            ? 'Select subject...'
            : '+ Add another subject...'}
        </option>
        {available.map((s) => (
          <option key={s.id} value={s.id}>
            {s.code} • {s.name}
          </option>
        ))}
      </select>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selectedIds.map((id) => {
            const sub = subjectMap.get(id);
            if (!sub) return null;
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
              >
                <span>
                  {sub.code} ({sub.name})
                </span>
                <button
                  type="button"
                  onClick={() => removeSubject(id)}
                  title="Remove subject"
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

export const FacultyManager: React.FC<FacultyManagerProps> = ({
  faculty,
  subjects,
  sections,
  settings,
  onChange,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [maxHoursPerDay, setMaxHoursPerDay] = useState('');
  const [maxHoursPerWeek, setMaxHoursPerWeek] = useState('');
  const [expandedFacultyId, setExpandedFacultyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<FacultyEditDraft | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchField, setSearchField] = useState<FacultySearchField>('code');
  const [searchQuery, setSearchQuery] = useState('');

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const sec of sections) {
      if (sec.department.trim()) set.add(sec.department.trim().toUpperCase());
    }
    for (const fac of faculty) {
      if (fac.department.trim()) set.add(fac.department.trim().toUpperCase());
    }
    return Array.from(set).sort();
  }, [sections, faculty]);

  const filteredFaculty = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return faculty;

    return faculty.filter((fac) => {
      if (searchField === 'code') {
        return fac.code.toLowerCase().includes(q);
      }
      if (searchField === 'name') {
        return fac.name.toLowerCase().includes(q);
      }
      if (searchField === 'email') {
        return (fac.email ?? '').toLowerCase().includes(q);
      }
      if (searchField === 'department') {
        return fac.department.toLowerCase().includes(q);
      }
      // searchField === 'subjects' (Subject Code)
      return (fac.subjectIds ?? []).some((id) => {
        const sub = subjectMap.get(id);
        return sub ? sub.code.toLowerCase().includes(q) : false;
      });
    });
  }, [faculty, searchField, searchQuery, subjectMap]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedCode = code.trim().toUpperCase();
    const dayMax = Number(maxHoursPerDay);
    const weekMax = Number(maxHoursPerWeek);
    if (!normalizedCode || !name.trim() || !department.trim() || !dayMax || !weekMax) return;

    const duplicate = faculty.some(
      (f) => f.code.trim().toUpperCase() === normalizedCode
    );
    if (duplicate) {
      setErrorMsg(`Faculty code "${normalizedCode}" already exists. Please use a unique code.`);
      return;
    }
    setErrorMsg(null);

    onChange([
      ...faculty,
      {
        id: `f-${Date.now()}`,
        code: normalizedCode,
        name: name.trim(),
        email: email.trim().toLowerCase() || undefined,
        department: department.trim(),
        subjectIds,
        maxHoursPerDay: Math.max(1, dayMax),
        maxHoursPerWeek: Math.max(1, weekMax),
        unavailableSlots: [],
      },
    ]);
    setCode('');
    setName('');
    setEmail('');
    setDepartment('');
    setSubjectIds([]);
    setMaxHoursPerDay('');
    setMaxHoursPerWeek('');
  };

  const startEdit = (fac: Faculty) => {
    setErrorMsg(null);
    setEditingId(fac.id);
    setEditDraft({
      id: fac.id,
      code: fac.code,
      name: fac.name,
      email: fac.email ?? '',
      department: fac.department,
      subjectIds: fac.subjectIds ?? [],
      maxHoursPerDay: String(fac.maxHoursPerDay),
      maxHoursPerWeek: String(fac.maxHoursPerWeek),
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
    const dayMax = Number(editDraft.maxHoursPerDay);
    const weekMax = Number(editDraft.maxHoursPerWeek);
    if (
      !normalizedCode ||
      !editDraft.name.trim() ||
      !editDraft.department.trim() ||
      !dayMax ||
      !weekMax
    ) {
      return;
    }

    const duplicate = faculty.some(
      (f) => f.id !== editDraft.id && f.code.trim().toUpperCase() === normalizedCode
    );
    if (duplicate) {
      setErrorMsg(`Faculty code "${normalizedCode}" already exists. Please use a unique code.`);
      return;
    }
    setErrorMsg(null);

    onChange(
      faculty.map((f) =>
        f.id === editDraft.id
          ? {
              ...f,
              code: normalizedCode,
              name: editDraft.name.trim(),
              email: editDraft.email.trim().toLowerCase() || undefined,
              department: editDraft.department.trim(),
              subjectIds: editDraft.subjectIds,
              maxHoursPerDay: Math.max(1, dayMax),
              maxHoursPerWeek: Math.max(1, weekMax),
            }
          : f
      )
    );
    cancelEdit();
  };

  const toggleSlot = (facId: string, slotKey: string) => {
    onChange(
      faculty.map((f) => {
        if (f.id !== facId) return f;
        const exists = f.unavailableSlots.includes(slotKey);
        return {
          ...f,
          unavailableSlots: exists
            ? f.unavailableSlots.filter((s) => s !== slotKey)
            : [...f.unavailableSlots, slotKey],
        };
      })
    );
  };

  const searchPlaceholder: Record<FacultySearchField, string> = {
    code: 'Search by faculty code (e.g. FAC01)...',
    name: 'Search by faculty name...',
    email: 'Search by Gmail / email...',
    department: 'Search by department (e.g. CSE)...',
    subjects: 'Search by subject code (e.g. CS3401)...',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Faculty Directory</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Add teaching staff with unique faculty codes, subjects handled, daily/weekly hour caps, and unavailable slots.
        </p>
      </div>

      {/* Exact order: Faculty Code (unique), Faculty Name, Gmail / Email, Department (dropdown), Subjects, Max/Day, Max/Week */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-9 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Faculty Code
          </label>
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="FAC01"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Faculty Name
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Dr. Ananya Krishnan"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Gmail / Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="faculty@gmail.com"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Department
          </label>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            required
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

        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Subjects (1 or more)
          </label>
          <SubjectMultiPicker
            allSubjects={subjects}
            selectedIds={subjectIds}
            onChange={setSubjectIds}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Max / Day
          </label>
          <input
            type="number"
            min={1}
            max={8}
            value={maxHoursPerDay}
            onChange={(e) => setMaxHoursPerDay(e.target.value)}
            placeholder="4"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Max / Week
          </label>
          <input
            type="number"
            min={1}
            max={40}
            value={maxHoursPerWeek}
            onChange={(e) => setMaxHoursPerWeek(e.target.value)}
            placeholder="18"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="flex items-start sm:pt-5">
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Faculty
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Search Bar + Filter Field Dropdown */}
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
            onChange={(e) => setSearchField(e.target.value as FacultySearchField)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="code">Faculty Code</option>
            <option value="name">Faculty Name</option>
            <option value="email">Gmail / Email</option>
            <option value="department">Department</option>
            <option value="subjects">Subject Code</option>
          </select>
        </div>
      </div>

      <div className="space-y-3">
        {filteredFaculty.map((fac) => {
          const isOpen = expandedFacultyId === fac.id;
          const isEditing = editingId === fac.id && editDraft !== null;
          const assignedSubjects = (fac.subjectIds ?? [])
            .map((id) => subjectMap.get(id))
            .filter((s): s is Subject => Boolean(s));

          return (
            <div
              key={fac.id}
              className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              {isEditing ? (
                <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-9">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Faculty Code
                    </label>
                    <input
                      value={editDraft.code}
                      onChange={(e) => {
                        setEditDraft({ ...editDraft, code: e.target.value });
                        if (errorMsg) setErrorMsg(null);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Faculty Name
                    </label>
                    <input
                      value={editDraft.name}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, name: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Gmail / Email
                    </label>
                    <input
                      type="email"
                      value={editDraft.email}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, email: e.target.value })
                      }
                      placeholder="faculty@gmail.com"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Department
                    </label>
                    <select
                      value={editDraft.department}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, department: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {!departmentOptions.includes(editDraft.department.toUpperCase()) &&
                        editDraft.department && (
                          <option value={editDraft.department}>{editDraft.department}</option>
                        )}
                      {departmentOptions.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="lg:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Subjects
                    </label>
                    <SubjectMultiPicker
                      allSubjects={subjects}
                      selectedIds={editDraft.subjectIds}
                      onChange={(ids) =>
                        setEditDraft({ ...editDraft, subjectIds: ids })
                      }
                      compact
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Max / Day
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={editDraft.maxHoursPerDay}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, maxHoursPerDay: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Max / Week
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={editDraft.maxHoursPerWeek}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, maxHoursPerWeek: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div className="flex items-end justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={saveEdit}
                      title="Save changes"
                      className="rounded-lg bg-emerald-600 p-2 text-white hover:bg-emerald-700"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      title="Cancel"
                      className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="flex h-9 min-w-[44px] shrink-0 items-center justify-center rounded-lg bg-indigo-50 px-2 text-xs font-bold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                      {fac.code}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-white">{fac.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {fac.department} • Max {fac.maxHoursPerDay} periods/day, {fac.maxHoursPerWeek} periods/week
                      </div>
                      {fac.email && (
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400">
                          <Mail className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{fac.email}</span>
                        </div>
                      )}
                      {assignedSubjects.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {assignedSubjects.map((sub) => (
                            <span
                              key={sub.id}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {sub.code} • {sub.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => setExpandedFacultyId(isOpen ? null : fac.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        fac.unavailableSlots.length > 0
                          ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <CalendarOff className="h-3.5 w-3.5" />
                      Availability ({fac.unavailableSlots.length} blocked)
                    </button>
                    <button
                      type="button"
                      title="Edit faculty"
                      onClick={() => startEdit(fac)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Delete faculty"
                      onClick={() => onChange(faculty.filter((f) => f.id !== fac.id))}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {isOpen && (
                <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Click cells to mark when {fac.name} is NOT available:</span>
                    {fac.unavailableSlots.length > 0 && (
                      <button
                        onClick={() =>
                          onChange(
                            faculty.map((f) =>
                              f.id === fac.id ? { ...f, unavailableSlots: [] } : f
                            )
                          )
                        }
                        className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-center text-xs">
                      <thead>
                        <tr>
                          <th className="p-1.5 text-left text-slate-500">Day</th>
                          {settings.periods.map((p) => (
                            <th key={p.index} className="p-1.5 font-semibold text-slate-600 dark:text-slate-300">
                              {p.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {settings.days.map((day) => (
                          <tr key={day}>
                            <td className="p-1.5 text-left font-medium text-slate-700 dark:text-slate-300">
                              {day}
                            </td>
                            {settings.periods.map((p) => {
                              const key = makeSlotKey(day, p.index);
                              const blocked = fac.unavailableSlots.includes(key);
                              return (
                                <td key={key} className="p-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleSlot(fac.id, key)}
                                    className={`w-full rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                                      blocked
                                        ? 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-800 dark:bg-rose-950/80 dark:text-rose-200'
                                        : 'border-slate-200 bg-white text-slate-500 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                    }`}
                                  >
                                    {blocked ? 'Blocked' : 'Free'}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {faculty.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
            No faculty added yet. Add a faculty member above to begin.
          </div>
        )}

        {faculty.length > 0 && filteredFaculty.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No faculty matching "{searchQuery}".{' '}
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Clear search
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
