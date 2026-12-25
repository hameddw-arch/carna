export interface LogBadge { label: string; cls: string }

const GREEN = 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300';
const RED = 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300';
const BLUE = 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300';

/**
 * Badge of one admin activity-log row. Decisions are stored with the generic types
 * create/add/delete/update, so the first word of the action text wins; that also
 * labels the rows saved before this rule.
 */
export function logBadge(type: string, action: string): LogBadge {
  const first = (action ?? '').trim().split(/\s+/)[0];
  if (first === 'رفض' || first === 'إيقاف' || first === 'إنهاء') return { label: first, cls: RED };
  if (first === 'قبول' || first === 'موافقة') return { label: 'قبول', cls: GREEN };
  if (first === 'استئناف') return { label: first, cls: GREEN };
  if (type === 'delete') return { label: 'حذف', cls: RED };
  if (type === 'create' || type === 'add') return { label: 'إضافة', cls: GREEN };
  return { label: 'تعديل', cls: BLUE };
}
