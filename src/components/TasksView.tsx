import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { RecurringSchedule, TaskItem, TaskPriority } from '../core/types';
import { createTask, formatDueTime, isTaskDueToday } from '../core/taskStore';

interface TasksViewProps {
  tasks: TaskItem[];
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (task: TaskItem) => void;
}

type TaskFilter = 'all' | 'today' | 'pending' | 'completed' | 'high';

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueAt, setDueAt] = useState('');
  const [recurring, setRecurring] = useState<RecurringSchedule>('none');
  const [notifyEnabled, setNotifyEnabled] = useState(true);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setNotes('');
    setPriority('medium');
    setDueAt('');
    setRecurring('none');
    setNotifyEnabled(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (editingId) {
      const existing = tasks.find((t) => t.id === editingId);
      if (existing) {
        onUpdateTask({
          ...existing,
          title: title.trim(),
          notes: notes.trim(),
          priority,
          dueAt: dueAt ? new Date(dueAt).toISOString() : '',
          recurring,
          notifyEnabled,
        });
      }
      resetForm();
      return;
    }

    const newTask = createTask({
      title,
      notes,
      priority,
      dueAt: dueAt ? new Date(dueAt).toISOString() : '',
      recurring,
      notifyEnabled,
    });
    onAddTask(newTask);
    resetForm();
  };

  const startEdit = (task: TaskItem) => {
    setEditingId(task.id);
    setTitle(task.title);
    setNotes(task.notes);
    setPriority(task.priority);
    setRecurring(task.recurring);
    setNotifyEnabled(task.notifyEnabled);
    if (task.dueAt) {
      const d = new Date(task.dueAt);
      if (!Number.isNaN(d.getTime())) {
        const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setDueAt(localIso);
      } else {
        setDueAt('');
      }
    } else {
      setDueAt('');
    }
  };

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (q && !t.title.toLowerCase().includes(q) && !t.notes.toLowerCase().includes(q)) {
          return false;
        }
        if (filter === 'today') return isTaskDueToday(t);
        if (filter === 'pending') return !t.completed;
        if (filter === 'completed') return t.completed;
        if (filter === 'high') return t.priority === 'high' && !t.completed;
        return true;
      })
      .sort((a, b) => Number(a.completed) - Number(b.completed));
  }, [tasks, search, filter]);

  return (
    <div className="space-y-6">
      {/* Create / Edit Task Form */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800/80">
          <h2 className="text-base font-semibold text-white">
            {editingId ? 'Edit Task & Reminder' : 'Create Task & Reminder'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-4 mt-4">
          <div className="md:col-span-6 space-y-1.5">
            <label htmlFor="task-title" className="text-xs font-medium text-slate-300">
              Task Title
            </label>
            <input
              id="task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Pay electricity bill or Standup meeting"
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="task-priority" className="text-xs font-medium text-slate-300">
              Priority
            </label>
            <select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="task-recurring" className="text-xs font-medium text-slate-300">
              Recurring Schedule
            </label>
            <select
              id="task-recurring"
              value={recurring}
              onChange={(e) => setRecurring(e.target.value as RecurringSchedule)}
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value="none">One-time</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          <div className="md:col-span-5 space-y-1.5">
            <label htmlFor="task-notes" className="text-xs font-medium text-slate-300">
              Notes (Optional)
            </label>
            <input
              id="task-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Extra details..."
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label htmlFor="task-due" className="text-xs font-medium text-slate-300">
              Due Date &amp; Time
            </label>
            <input
              id="task-due"
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 flex items-end justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer pb-2.5">
              <input
                type="checkbox"
                checked={notifyEnabled}
                onChange={(e) => setNotifyEnabled(e.target.checked)}
                className="accent-cyan-400 w-4 h-4 rounded"
              />
              <span>Reminder alert</span>
            </label>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{editingId ? 'Save' : 'Add Task'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Task List & Search */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#070B14] border border-slate-800">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'today', label: 'Today' },
                { id: 'pending', label: 'Open' },
                { id: 'high', label: 'High Priority' },
                { id: 'completed', label: 'Done' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            {tasks.length === 0
              ? 'No tasks yet. Create your first task or ask ULTRON via voice or chat.'
              : 'No tasks match your current search or filter.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {filteredTasks.map((task) => {
              const priorityColor =
                task.priority === 'high'
                  ? 'text-red-400'
                  : task.priority === 'medium'
                    ? 'text-amber-400'
                    : 'text-slate-400';

              return (
                <li
                  key={task.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                      className="mt-0.5 text-slate-400 hover:text-cyan-400 cursor-pointer shrink-0"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div>
                      <p
                        className={`text-sm font-medium ${
                          task.completed ? 'line-through text-slate-500' : 'text-white'
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.notes && (
                        <p className="text-xs text-slate-400 mt-0.5">{task.notes}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1.5 font-mono-tabular">
                        <span className={priorityColor}>{task.priority} priority</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDueTime(task.dueAt)}</span>
                        {task.recurring !== 'none' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-violet-300">
                              <Repeat className="w-3 h-3" />
                              <span>{task.recurring}</span>
                            </span>
                          </>
                        )}
                        {task.notifyEnabled && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-cyan-300">
                              <Bell className="w-3 h-3" />
                              <span>Alert on</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => startEdit(task)}
                      aria-label="Edit task"
                      className="p-2 rounded-lg border border-slate-800 hover:border-cyan-500/50 text-slate-400 hover:text-cyan-300 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task)}
                      aria-label="Delete task"
                      className="p-2 rounded-lg border border-slate-800 hover:border-red-500/50 text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
