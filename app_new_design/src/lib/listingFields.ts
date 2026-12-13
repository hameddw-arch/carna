// Labels and form parsing for the coded listing columns (migration 24).
// Stored values are short English codes (see DECISIONS.md); the UI only shows the Arabic labels.
import type {
  AccidentHistory,
  BodyType,
  CarCondition,
  CustomsStatus,
  PaintStatus,
  PlateType,
} from '../types';

export const CUSTOMS_STATUS_LABELS: Record<CustomsStatus, string> = {
  cleared: 'مجمركة',
  not_cleared: 'غير مجمركة',
  temporary: 'إدخال مؤقت',
};

export const PLATE_TYPE_LABELS: Record<PlateType, string> = {
  private: 'خاصة',
  public: 'عامة',
  none: 'بدون لوحة',
};

export const PAINT_STATUS_LABELS: Record<PaintStatus, string> = {
  original: 'أصلية بالكامل',
  partial: 'مدهونة جزئياً',
  full: 'مدهونة بالكامل',
};

export const ACCIDENT_HISTORY_LABELS: Record<AccidentHistory, string> = {
  none: 'لا يوجد',
  minor: 'بسيط',
  major: 'كبير',
};

export const BODY_TYPE_LABELS: Record<BodyType, string> = {
  sedan: 'سيدان',
  suv: 'دفع رباعي (SUV)',
  pickup: 'بيك أب',
  van: 'فان',
  hatchback: 'هاتشباك',
  coupe: 'كوبيه',
};

export const CONDITION_LABELS: Record<CarCondition, string> = {
  new: 'جديدة',
  used: 'مستعملة',
};

/** Parts a seller can tick when the paint is partial. Stored as these Arabic strings. */
export const PAINTABLE_PARTS = [
  'غطاء المحرك',
  'السقف',
  'صندوق الخلف',
  'الباب الأمامي الأيمن',
  'الباب الأمامي الأيسر',
  'الباب الخلفي الأيمن',
  'الباب الخلفي الأيسر',
  'الرفرف الأمامي الأيمن',
  'الرفرف الأمامي الأيسر',
  'الرفرف الخلفي الأيمن',
  'الرفرف الخلفي الأيسر',
  'الصدام الأمامي',
  'الصدام الخلفي',
] as const;

export function labelOf<K extends string>(labels: Record<K, string>, value: string | null | undefined): string | null {
  if (!value) return null;
  return (labels as Record<string, string>)[value] ?? null;
}

function codeOrNull<K extends string>(labels: Record<K, string>, raw: FormDataEntryValue | null): K | null {
  return typeof raw === 'string' && raw in labels ? (raw as K) : null;
}

function textOrNull(raw: FormDataEntryValue | null, max: number): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t ? t.slice(0, max) : null;
}

/** Reads the P1-09 market fields (and P1-03 body type / condition) from a listing form. */
export function readMarketFields(fd: FormData) {
  const paint = codeOrNull(PAINT_STATUS_LABELS, fd.get('paint_status'));
  const parts = fd.getAll('painted_parts').filter((p): p is string => typeof p === 'string' && p !== '');
  const plate = codeOrNull(PLATE_TYPE_LABELS, fd.get('plate_type'));
  const ownersRaw = fd.get('owners_count');
  const owners = typeof ownersRaw === 'string' && ownersRaw.trim() !== '' ? Number(ownersRaw) : NaN;
  return {
    condition: codeOrNull(CONDITION_LABELS, fd.get('condition')),
    body_type: codeOrNull(BODY_TYPE_LABELS, fd.get('body_type')),
    customs_status: codeOrNull(CUSTOMS_STATUS_LABELS, fd.get('customs_status')),
    plate_type: plate,
    plate_governorate: plate && plate !== 'none' ? textOrNull(fd.get('plate_governorate'), 60) : null,
    paint_status: paint,
    painted_parts: paint === 'partial' && parts.length ? parts : null,
    owners_count: Number.isInteger(owners) && owners >= 0 && owners <= 50 ? owners : null,
    accident_history: codeOrNull(ACCIDENT_HISTORY_LABELS, fd.get('accident_history')),
    is_negotiable: fd.get('is_negotiable') === 'on',
    accepts_swap: fd.get('accepts_swap') === 'on',
  };
}
