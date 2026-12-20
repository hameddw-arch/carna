import type { RentalOffice } from '../../lib/queries/rentals';
import { BODY_TYPE_LABELS } from '../../lib/listingFields';

export function bodyLabel(code: string | null) {
  return code ? (BODY_TYPE_LABELS as Record<string, string>)[code] ?? code : null;
}

export const STATUS_INFO: Record<RentalOffice['status'], { label: string; cls: string }> = {
  pending: { label: 'قيد المراجعة', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' },
  approved: { label: 'مقبول', cls: 'bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-200' },
  suspended: { label: 'موقوف', cls: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200' },
};
