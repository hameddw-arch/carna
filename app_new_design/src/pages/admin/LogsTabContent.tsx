import Icon from '../../components/Icon';
import { logBadge } from '../../lib/activityLog';

interface LogsTabContentProps {
  activityLogs: any[];
}

export function LogsTabContent({ activityLogs }: LogsTabContentProps) {
  return (
    <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm">
      <div className="p-md border-b border-border-light">
        <h2 className="font-headline-sm text-headline-sm">سجل الأنشطة ({activityLogs.length})</h2>
      </div>
      <div className="divide-y divide-border-light">
        {activityLogs.length === 0 ? (
          <div className="p-md text-center text-tertiary">لا توجد أنشطة مسجلة</div>
        ) : (
          activityLogs.map(log => {
            const badge = logBadge(log.type, log.action);
            const iconColor = log.color === 'blue' ? 'text-blue-600 dark:text-blue-400' : log.color === 'green' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400';

            return (
              <div key={log.id} data-testid="activity-log" className="p-md flex items-start gap-md">
                <div className={`p-2 rounded-lg ${iconColor}`}>
                  <Icon name={log.icon} className="text-lg" />
                </div>
                <div className="flex-grow min-w-0 break-words">
                  <p className="font-label-lg font-bold">{log.action}</p>
                  <p className="text-body-sm text-tertiary">
                    {log.users?.name || 'Admin'} • {new Date(log.created_at).toLocaleDateString('ar-SY-u-nu-latn')}
                  </p>
                </div>
                <span className={`shrink-0 px-2 py-1 rounded text-[12px] font-bold ${badge.cls}`}>{badge.label}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
