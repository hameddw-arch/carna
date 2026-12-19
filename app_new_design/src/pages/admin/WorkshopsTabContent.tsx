import Icon from '../../components/Icon';

const STATUS: Record<string, { label: string; color: string }> = {
  active: { label: 'فعالة', color: 'bg-green-500' },
  inactive: { label: 'معطلة', color: 'bg-gray-400' },
  pending: { label: 'بانتظار الموافقة', color: 'bg-orange-500' },
  rejected: { label: 'مرفوضة', color: 'bg-red-500' },
};

interface WorkshopsTabContentProps {
  workshops: any[];
  onToggleWorkshop: (id: string, currentStatus: string) => void;
  onDeleteWorkshop: (id: string) => void;
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
}

export function WorkshopsTabContent({
  workshops,
  onToggleWorkshop,
  onDeleteWorkshop
}: WorkshopsTabContentProps) {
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
              <th className="p-md font-medium text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-light text-body-sm">
            {workshops.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-md text-center text-tertiary">لا توجد ورش</td>
              </tr>
            ) : (
              workshops.map(ws => (
                <tr key={ws.id} className="hover:bg-surface-container-lowest transition-colors">
                  <td className="p-md font-bold">{ws.name}</td>
                  <td className="p-md">{ws.users?.name ?? '—'}</td>
                  <td className="p-md text-tertiary">{ws.created_at ? new Date(ws.created_at).toLocaleDateString('ar-EG') : '—'}</td>
                  <td className="p-md text-center">
                    <span className={`px-2 py-1 rounded text-[10px] font-bold text-white ${(STATUS[ws.status] ?? STATUS.inactive).color}`}>
                      {(STATUS[ws.status] ?? STATUS.inactive).label}
                    </span>
                  </td>
                  <td className="p-md text-center">
                    <div className="flex items-center justify-center gap-2">
                      {/* Pending and rejected workshops are handled in the approvals tab. */}
                      {(ws.status === 'active' || ws.status === 'inactive') && (
                        <button
                          onClick={() => onToggleWorkshop(ws.id, ws.status)}
                          className="p-1 text-tertiary hover:text-primary transition-colors"
                          title={ws.status === 'active' ? 'تعطيل' : 'تفعيل'}
                          aria-label={ws.status === 'active' ? 'تعطيل' : 'تفعيل'}
                        >
                          <Icon name={ws.status === 'active' ? 'toggle_on' : 'toggle_off'} className="text-sm" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteWorkshop(ws.id)}
                        className="p-1 text-tertiary hover:text-error transition-colors"
                        title="حذف"
                      >
                        <Icon name="delete" className="text-sm" />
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
