import { useState } from 'react';
import type { ListingRow } from '../../types';
import {
  ACCIDENT_HISTORY_LABELS,
  BODY_TYPE_LABELS,
  CONDITION_LABELS,
  CUSTOMS_STATUS_LABELS,
  PAINTABLE_PARTS,
  PAINT_STATUS_LABELS,
  PLATE_TYPE_LABELS,
} from '../../lib/listingFields';

interface MarketFieldsProps {
  initial?: Partial<ListingRow> | null;
  governorates: string[];
}

const inputClass =
  'bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all';
const labelClass = 'font-label-lg text-label-lg text-on-surface-variant';

function Options({ labels }: { labels: Record<string, string> }) {
  return (
    <>
      <option value="">غير محدد</option>
      {Object.entries(labels).map(([code, label]) => (
        <option key={code} value={code}>{label}</option>
      ))}
    </>
  );
}

/** P1-09: Syrian-market details. All optional; read them back with readMarketFields(). */
export default function MarketFields({ initial, governorates }: MarketFieldsProps) {
  const [plate, setPlate] = useState(initial?.plate_type ?? '');
  const [paint, setPaint] = useState(initial?.paint_status ?? '');
  const painted = new Set(initial?.painted_parts ?? []);
  const plateGov = initial?.plate_governorate ?? '';
  const govOptions = plateGov && !governorates.includes(plateGov) ? [plateGov, ...governorates] : governorates;

  return (
    <div className="flex flex-col gap-md">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
        <div className="flex flex-col gap-xs">
          <label htmlFor="mf-condition" className={labelClass}>الحالة</label>
          <select id="mf-condition" name="condition" defaultValue={initial?.condition ?? ''} className={inputClass}>
            <Options labels={CONDITION_LABELS} />
          </select>
        </div>
        <div className="flex flex-col gap-xs">
          <label htmlFor="mf-body" className={labelClass}>الفئة (نوع الهيكل)</label>
          <select id="mf-body" name="body_type" defaultValue={initial?.body_type ?? ''} className={inputClass}>
            <Options labels={BODY_TYPE_LABELS} />
          </select>
        </div>
        <div className="flex flex-col gap-xs">
          <label htmlFor="mf-customs" className={labelClass}>وضع الجمارك</label>
          <select id="mf-customs" name="customs_status" defaultValue={initial?.customs_status ?? ''} className={inputClass}>
            <Options labels={CUSTOMS_STATUS_LABELS} />
          </select>
        </div>
        <div className="flex flex-col gap-xs">
          <label htmlFor="mf-accident" className={labelClass}>سجل الحوادث</label>
          <select id="mf-accident" name="accident_history" defaultValue={initial?.accident_history ?? ''} className={inputClass}>
            <Options labels={ACCIDENT_HISTORY_LABELS} />
          </select>
        </div>
        <div className="flex flex-col gap-xs">
          <label htmlFor="mf-plate" className={labelClass}>نوع اللوحة</label>
          <select id="mf-plate" name="plate_type" value={plate} onChange={e => setPlate(e.target.value)} className={inputClass}>
            <Options labels={PLATE_TYPE_LABELS} />
          </select>
        </div>
        {plate && plate !== 'none' && (
          <div className="flex flex-col gap-xs">
            <label htmlFor="mf-plate-gov" className={labelClass}>محافظة اللوحة</label>
            <select id="mf-plate-gov" name="plate_governorate" defaultValue={plateGov} className={inputClass}>
              <option value="">غير محدد</option>
              {govOptions.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-xs">
          <label htmlFor="mf-owners" className={labelClass}>عدد المالكين السابقين</label>
          <input
            id="mf-owners"
            name="owners_count"
            type="number"
            inputMode="numeric"
            min={0}
            max={50}
            dir="ltr"
            defaultValue={initial?.owners_count ?? ''}
            className={inputClass}
            placeholder="مثال: 2"
          />
        </div>
        <div className="flex flex-col gap-xs">
          <label htmlFor="mf-paint" className={labelClass}>حالة الدهان</label>
          <select id="mf-paint" name="paint_status" value={paint} onChange={e => setPaint(e.target.value)} className={inputClass}>
            <Options labels={PAINT_STATUS_LABELS} />
          </select>
        </div>
      </div>

      {paint === 'partial' && (
        <fieldset className="flex flex-col gap-xs">
          <legend className={`${labelClass} mb-xs`}>القطع المدهونة</legend>
          <div className="flex flex-wrap gap-xs">
            {PAINTABLE_PARTS.map(part => (
              <label
                key={part}
                className="flex items-center gap-xs border border-border-light rounded-full px-sm py-xs cursor-pointer text-body-sm has-[:checked]:border-accent-yellow has-[:checked]:bg-surface-container min-h-[44px]"
              >
                <input type="checkbox" name="painted_parts" value={part} defaultChecked={painted.has(part)} className="accent-[#FFB800]" />
                {part}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap gap-md">
        <label className="flex items-center gap-xs cursor-pointer min-h-[44px]">
          <input type="checkbox" name="is_negotiable" defaultChecked={!!initial?.is_negotiable} className="w-5 h-5 accent-[#FFB800]" />
          <span className="font-body-md">السعر قابل للتفاوض</span>
        </label>
        <label className="flex items-center gap-xs cursor-pointer min-h-[44px]">
          <input type="checkbox" name="accepts_swap" defaultChecked={!!initial?.accepts_swap} className="w-5 h-5 accent-[#FFB800]" />
          <span className="font-body-md">أقبل المقايضة</span>
        </label>
      </div>
    </div>
  );
}
