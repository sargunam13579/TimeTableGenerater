import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ClassSection } from '../../types/timetable';

interface SectionsManagerProps {
  sections: ClassSection[];
  onChange: (sections: ClassSection[]) => void;
}

export const SectionsManager: React.FC<SectionsManagerProps> = ({
  sections,
  onChange,
}) => {
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState(1);
  const [sectionCode, setSectionCode] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ClassSection | null>(null);

  const romanYear = (y: number) => ['I', 'II', 'III', 'IV', 'V'][y - 1] ?? String(y);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const dept = department.trim().toUpperCase();
    const sec = sectionCode.trim().toUpperCase();
    if (!dept || !sec) return;
    const newItem: ClassSection = {
      id: `sec-${Date.now()}`,
      department: dept,
      year,
      section: sec,
      label: `${dept} • ${romanYear(year)} Year ${sec}`,
      studentCount: 0,
    };
    onChange([...sections, newItem]);
    setSectionCode('');
  };

  const handleSaveEdit = () => {
    if (!editDraft) return;
    const dept = editDraft.department.trim().toUpperCase();
    const sec = editDraft.section.trim().toUpperCase();
    if (!dept || !sec) return;
    const updated: ClassSection = {
      ...editDraft,
      department: dept,
      section: sec,
      label: `${dept} • ${romanYear(editDraft.year)} Year ${sec}`,
    };
    onChange(sections.map((s) => (s.id === updated.id ? updated : s)));
    setEditingId(null);
    setEditDraft(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Department & Sections
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Define departments, academic years, and class sections.
        </p>
      </div>

      {/* Add Form */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Department
          </label>
          <input
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="CSE / ECE"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Year
          </label>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {[1, 2, 3, 4].map((y) => (
              <option key={y} value={y}>
                Year {y} ({romanYear(y)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Section
          </label>
          <input
            value={sectionCode}
            onChange={(e) => setSectionCode(e.target.value)}
            placeholder="A / B"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Section
          </button>
        </div>
      </form>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Batch Label</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Year</th>
              <th className="px-4 py-3">Section</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {sections.map((sec) => {
              const isEditing = editingId === sec.id && editDraft;
              return (
                <tr key={sec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {isEditing
                      ? `${editDraft.department.trim().toUpperCase() || '...'} • ${romanYear(editDraft.year)} Year ${editDraft.section.trim().toUpperCase() || '...'}`
                      : sec.label}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      <input
                        value={editDraft.department}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, department: e.target.value })
                        }
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-xs uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    ) : (
                      sec.department
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      <select
                        value={editDraft.year}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, year: Number(e.target.value) })
                        }
                        className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        {[1, 2, 3, 4].map((y) => (
                          <option key={y} value={y}>
                            Year {y} ({romanYear(y)})
                          </option>
                        ))}
                      </select>
                    ) : (
                      `Year ${sec.year} (${romanYear(sec.year)})`
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {isEditing ? (
                      <input
                        value={editDraft.section}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, section: e.target.value })
                        }
                        className="w-16 rounded border border-slate-300 px-2 py-1 text-xs uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    ) : (
                      sec.section
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isEditing ? (
                      <div className="inline-flex gap-1">
                        <button
                          onClick={handleSaveEdit}
                          className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                          }}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex gap-1">
                        <button
                          onClick={() => {
                            setEditingId(sec.id);
                            setEditDraft({ ...sec });
                          }}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => onChange(sections.filter((s) => s.id !== sec.id))}
                          className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {sections.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                  No sections added yet. Add a department and section above to begin.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
