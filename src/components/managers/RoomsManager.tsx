import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Room } from '../../types/timetable';

interface RoomsManagerProps {
  rooms: Room[];
  onChange: (rooms: Room[]) => void;
}

export const RoomsManager: React.FC<RoomsManagerProps> = ({ rooms, onChange }) => {
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onChange([
      ...rooms,
      {
        id: `r-${Date.now()}`,
        name: name.trim(),
      },
    ]);
    setName('');
  };

  const handleSaveEdit = (id: string) => {
    if (!editName.trim()) return;
    onChange(rooms.map((r) => (r.id === id ? { ...r, name: editName.trim() } : r)));
    setEditingId(null);
    setEditName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Rooms & Labs</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Add shared rooms like Labs, Library, or Seminar Halls (regular classes automatically use each section&apos;s own classroom).
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Room / Lab Name
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="LH-301 / CS Lab-1"
            required
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Room
        </button>
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map((room) => {
          const isEditing = editingId === room.id;
          return (
            <div
              key={room.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              {isEditing ? (
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              ) : (
                <span className="font-semibold text-slate-900 dark:text-white">{room.name}</span>
              )}

              {isEditing ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSaveEdit(room.id)}
                    className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditName('');
                    }}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Edit room"
                    onClick={() => {
                      setEditingId(room.id);
                      setEditName(room.name);
                    }}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Delete room"
                    onClick={() => onChange(rooms.filter((r) => r.id !== room.id))}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {rooms.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
            No rooms or labs added yet. Add a room above to begin.
          </div>
        )}
      </div>
    </div>
  );
};
