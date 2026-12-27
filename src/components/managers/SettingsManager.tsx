import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CollegeSettings, DayOfWeek } from '../../types/timetable';

interface SettingsManagerProps {
  settings: CollegeSettings;
  onChange: (settings: CollegeSettings) => void;
}

const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const SettingsManager: React.FC<SettingsManagerProps> = ({ settings, onChange }) => {
  const toggleDay = (day: DayOfWeek) => {
    const exists = settings.days.includes(day);
    const nextDays = exists
      ? settings.days.filter((d) => d !== day)
      : ALL_DAYS.filter((d) => d === day || settings.days.includes(d));
    onChange({ ...settings, days: nextDays });
  };

  const updatePeriod = (idx: number, field: 'label' | 'startTime' | 'endTime', val: string) => {
    const nextPeriods = settings.periods.map((p, i) =>
      i === idx ? { ...p, [field]: val } : p
    );
    onChange({ ...settings, periods: nextPeriods });
  };

  const addPeriod = () => {
    const nextIdx = settings.periods.length;
    onChange({
      ...settings,
      periods: [
        ...settings.periods,
        {
          index: nextIdx,
          label: `P${nextIdx + 1}`,
          startTime: '',
          endTime: '',
        },
      ],
    });
  };

  const removeLastPeriod = () => {
    if (settings.periods.length === 0) return;
    const nextPeriods = settings.periods.slice(0, -1);
    onChange({
      ...settings,
      periods: nextPeriods,
      breakAfterPeriods: (settings.breakAfterPeriods ?? []).filter(
        (idx) => idx < nextPeriods.length - 1
      ),
      lunchAfterPeriod:
        settings.lunchAfterPeriod !== null && settings.lunchAfterPeriod >= nextPeriods.length - 1
          ? null
          : settings.lunchAfterPeriod,
    });
  };

  const toggleShortBreak = (periodIdx: number) => {
    const current = settings.breakAfterPeriods ?? [];
    const exists = current.includes(periodIdx);
    const nextBreaks = exists
      ? current.filter((idx) => idx !== periodIdx)
      : [...current, periodIdx].sort((a, b) => a - b);
    onChange({
      ...settings,
      breakAfterPeriods: nextBreaks,
      lunchAfterPeriod:
        settings.lunchAfterPeriod === periodIdx ? null : settings.lunchAfterPeriod,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">College Timing & Rules</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Customize institution header, working days, bell schedule, and break/lunch boundaries.
        </p>
      </div>

      {/* Institution details: College Code then College / Institution Name */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            College Code
          </label>
          <input
            value={settings.collegeCode}
            onChange={(e) => onChange({ ...settings, collegeCode: e.target.value })}
            placeholder="e.g. SVCE"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            College / Institution Name
          </label>
          <input
            value={settings.collegeName}
            onChange={(e) => onChange({ ...settings, collegeName: e.target.value })}
            placeholder="Enter college / institution name"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      {/* Working days & Break boundaries */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Working Days
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ALL_DAYS.map((day) => {
              const active = settings.days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Short Break After (Multiple)
          </label>
          {settings.periods.length <= 1 ? (
            <div className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400 dark:border-slate-700">
              Add at least 2 periods below to choose short breaks.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {settings.periods.slice(0, -1).map((p) => {
                const active = (settings.breakAfterPeriods ?? []).includes(p.index);
                return (
                  <button
                    key={p.index}
                    type="button"
                    onClick={() => toggleShortBreak(p.index)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    After {p.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Lunch Break After
          </label>
          <select
            value={settings.lunchAfterPeriod ?? ''}
            onChange={(e) => {
              const nextLunch = e.target.value === '' ? null : Number(e.target.value);
              onChange({
                ...settings,
                lunchAfterPeriod: nextLunch,
                breakAfterPeriods:
                  nextLunch !== null
                    ? (settings.breakAfterPeriods ?? []).filter((idx) => idx !== nextLunch)
                    : settings.breakAfterPeriods ?? [],
              });
            }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">No lunch break</option>
            {settings.periods.slice(0, -1).map((p) => (
              <option key={p.index} value={p.index}>
                After {p.label} ({p.endTime})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Period timings */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Daily Period Slots ({settings.periods.length} periods/day)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Consecutive lab sessions automatically avoid crossing your Lunch Break boundary.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={removeLastPeriod}
              disabled={settings.periods.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Last
            </button>
            <button
              type="button"
              onClick={addPeriod}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Period
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {settings.periods.map((p, idx) => (
            <div
              key={p.index}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60"
            >
              <input
                value={p.label}
                onChange={(e) => updatePeriod(idx, 'label', e.target.value)}
                className="mb-2 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={p.startTime}
                  onChange={(e) => updatePeriod(idx, 'startTime', e.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="time"
                  value={p.endTime}
                  onChange={(e) => updatePeriod(idx, 'endTime', e.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
