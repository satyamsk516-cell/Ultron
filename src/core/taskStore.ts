import { RecurringSchedule, TaskItem, TaskPriority } from './types';

const TASKS_STORAGE_KEY = 'ultron_tasks_v1';

export function loadTasks(): TaskItem[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is TaskItem => Boolean(t && typeof t.id === 'string' && typeof t.title === 'string')
    );
  } catch {
    return [];
  }
}

export function saveTasks(tasks: TaskItem[]): void {
  localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
}

export function createTask(input: {
  title: string;
  notes?: string;
  priority?: TaskPriority;
  dueAt?: string;
  recurring?: RecurringSchedule;
  notifyEnabled?: boolean;
}): TaskItem {
  return {
    id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: input.title.trim(),
    notes: (input.notes ?? '').trim(),
    priority: input.priority ?? 'medium',
    dueAt: input.dueAt ?? '',
    recurring: input.recurring ?? 'none',
    completed: false,
    notifyEnabled: input.notifyEnabled ?? true,
    createdAt: new Date().toISOString(),
  };
}

export function computeNextOccurrence(currentDueIso: string, recurring: RecurringSchedule): string {
  const base = currentDueIso ? new Date(currentDueIso) : new Date();
  if (Number.isNaN(base.getTime())) {
    return '';
  }
  const next = new Date(base.getTime());
  if (recurring === 'daily') {
    next.setDate(next.getDate() + 1);
  } else if (recurring === 'weekdays') {
    do {
      next.setDate(next.getDate() + 1);
    } while (next.getDay() === 0 || next.getDay() === 6);
  } else if (recurring === 'weekly') {
    next.setDate(next.getDate() + 7);
  } else if (recurring === 'monthly') {
    next.setMonth(next.getMonth() + 1);
  }
  return next.toISOString();
}

export function isTaskDueToday(task: TaskItem): boolean {
  if (!task.dueAt) return !task.completed;
  const due = new Date(task.dueAt);
  if (Number.isNaN(due.getTime())) return false;
  const now = new Date();
  return (
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate()
  );
}

export function formatDueTime(iso: string): string {
  if (!iso) return 'No due time';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
