import { useState } from 'react';
import Icon from '../../components/Icon';

const STATUS: Record<string, { label: string; color: string }> = {
  active: { label: 'فعالة', color: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
  inactive: { label: 'معطلة', color: 'bg-surface-container-highest text-on-surface' },
  pending: { label: 'بانتظار الموافقة', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  rejected: { label: 'مرفوضة', color: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
};

interface WorkshopsTabContentProps {
  workshops: any[];
  onToggleWorkshop: (id: string, currentStatus: string) => void;
  onDeleteWorkshop: (id: string) => void;
  /** Grants or revokes the badge through admin_set_service_verified (admin-only on the server). */
  onSetVerified: (id: string, value: boolean, note: string) => Promise<boolean>;
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
}

export function WorkshopsTabContent({
  workshops,
  onToggleWorkshop,
  onDeleteWorkshop,
  onSetVerified
}: WorkshopsTabContentProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(id: string, value: boolean) {
    setSaving(true);
    const ok = await onSetVerified(id, value, note.trim());
    setSaving(false);
    if (ok) { setEditing(null); setNote(''); }
  }

  return (
    <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm">
      <div className="p-md border-b border-border-light">
        <h2 className="font-headline-sm text-headline-sm">الورش ({workshops.length})</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-right">
          <thead className="bg-surface-container-low text-tertiary text-label-sm border-b border-border-light">
            <tr>
              <th className="p-md font-medium">اسم الورشة</th>
              <th className="p-md font-medium">المالك</th>
              <th className="p-md font-medium">تاريخ الإضافة</th>
              <th className="p-md font-medium text-center">الحالة</th>
              <th className="p-md font-medium text-center">التوثيق</th>
              <th className="p-md font-medium text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-light text-body-sm">
            {workshops.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-md text-center text-tertiary">لا توجد ورش</td>
              </tr>
            ) : (
              workshops.map(ws => (
                <tr key={ws.id} data-testid="admin-workshop" className="hover:bg-surface-container-lowest transition-colors align-top">
                  <td className="p-md font-bold">{ws.name}</td>
                  <td className="p-md">{ws.users?.name ?? '—'}</td>
                  <td className="p-md text-tertiary">{ws.created_at ? new Date(ws.created_at).toLocaleDateString('ar-SY-u-nu-latn') : '—'}</td>
                  <td className="p-md text-center">
                    <span className={`px-2 py-1 rounded text-[12px] font-bold whitespace-nowrap ${(STATUS[ws.status] ?? STATUS.inactive).color}`}>
                      {(STATUS[ws.status] ?? STATUS.inactive).label}
                    </span>
                  </td>
                  <td className="p-md text-center min-w-[11rem]">
                    {editing === ws.id ? (
                      <div className="flex flex-col gap-xs text-start">
                        <label htmlFor={`vnote-${ws.id}`} className="text-label-sm text-text-muted">
                          {ws.verified ? 'سبب سحب التوثيق' : 'ملاحظة التوثيق'} (تصل إلى صاحب الورشة)
                        </label>
                        <textarea id={`vnote-${ws.id}`} rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)}
                          className="w-full px-2 py-1 rounded border border-border-light bg-surface text-body-sm text-on-surface" />
                        <div className="flex gap-xs">
                          <button onClick={() => submit(ws.id, !ws.verified)} disabled={saving}
                            className={`flex-1 rounded px-2 py-1 text-label-sm font-bold min-h-[44px] disabled:opacity-50 ${ws.verified ? 'bg-error text-white' : 'bg-primary-container text-on-primary-container'}`}>
                            {ws.verified ? 'سحب التوثيق' : 'توثيق'}
                          </button>
                          <button onClick={() => { setEditing(null); setNote(''); }} className="flex-1 rounded border border-border-light px-2 py-1 text-label-sm min-h-[44px]">إلغاء</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1">
                        <span className={`inline-flex items-center gap-1 text-label-sm font-bold ${ws.verified ? 'text-green-700 dark:text-green-400' : 'text-text-muted'}`}>
                          <Icon name={ws.verified ? 'verified' : 'shield'} className="text-[16px]" />
                          {ws.verified ? 'موثّقة' : 'غير موثّقة'}
                        </span>
                        {ws.verified_note && <span className="text-label-sm text-text-muted max-w-[12rem] break-words">{ws.verified_note}</span>}
                        <button onClick={() => { setEditing(ws.id); setNote(''); }} className="text-label-sm text-primary underline min-h-[44px] px-sm">
                          {ws.verified ? 'سحب' : 'منح التوثيق'}
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="p-md text-center">
                    <div className="flex items-center justify-center gap-2">
                      {/* Pending and rejected workshops are handled in the approvals tab. */}
                      {(ws.status === 'active' || ws.status === 'inactive') && (
                        <button
                          onClick={() => onToggleWorkshop(ws.id, ws.status)}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-tertiary hover:text-primary transition-colors"
                          title={ws.status === 'active' ? 'تعطيل' : 'تفعيل'}
                          aria-label={ws.status === 'active' ? 'تعطيل' : 'تفعيل'}
                        >
                          <Icon name={ws.status === 'active' ? 'toggle_on' : 'toggle_off'} className="text-[20px]" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteWorkshop(ws.id)}
                        className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-tertiary hover:text-error transition-colors"
                        title="حذف"
                        aria-label="حذف"
                      >
                        <Icon name="delete" className="text-[20px]" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
