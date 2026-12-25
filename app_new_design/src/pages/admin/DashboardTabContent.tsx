import { PriceReviewPanel } from './PriceReviewPanel';
import Icon from '../../components/Icon';
import ReceiptButton from '../../components/ReceiptButton';
import { useSiteSettings } from '../../hooks/useSiteSettings';
import { formatSyp } from '../../lib/format';

// P2-05: a top-up request still pending after this many days is overdue.
const OVERDUE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const pendingDays = (createdAt: string) => Math.floor((Date.now() - new Date(createdAt).getTime()) / DAY_MS);

interface DashboardTabContentProps {
  stats: any;
  listings: any[];
  pendingTxs: any[];
  onToggleListing: (id: string, currentStatus: string) => void;
  onToggleInspected: (id: string, inspected: boolean) => void;
  onDeleteListing: (id: string) => void;
  onApproveTransaction: (txId: string, userId: string, amount: number) => void;
  onRejectTransaction?: (txId: string) => void;
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
  onOpenAllListings?: () => void;
}

export function DashboardTabContent({
  stats,
  listings,
  pendingTxs,
  onToggleListing,
  onToggleInspected,
  onDeleteListing,
  onApproveTransaction,
  onRejectTransaction,
  onAddLog,
  onOpenAllListings
}: DashboardTabContentProps) {
  const settings = useSiteSettings();
  const methodName = (id: string) => settings?.payment_methods.find(m => m.id === id)?.name ?? id;
  const overdue = pendingTxs.filter(tx => pendingDays(tx.created_at) > OVERDUE_DAYS).length;
  return (
    <>
      {/* KPI Cards Section */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-md mb-xl">
        <div className="bg-surface-white border border-border-light p-lg rounded-xl shadow-sm relative overflow-hidden flex justify-between items-center">
          <div>
            <p className="text-tertiary font-label-lg text-label-lg mb-1">إجمالي الإعلانات</p>
            <p className="font-headline-md text-headline-md text-on-surface">{stats?.listingsCount || 0}</p>
          </div>
          <div className="bg-green-50 p-2 rounded-lg text-green-600">
            <Icon name="trending_up" />
          </div>
        </div>
        <div className="bg-surface-white border border-border-light p-lg rounded-xl shadow-sm relative overflow-hidden flex justify-between items-center">
          <div>
            <p className="text-tertiary font-label-lg text-label-lg mb-1">المستخدمون</p>
            <p className="font-headline-md text-headline-md text-on-surface">{stats?.usersCount || 0}</p>
          </div>
          <div className="bg-green-50 p-2 rounded-lg text-green-600">
            <Icon name="trending_up" />
          </div>
        </div>
        <div className="bg-surface-white border border-border-light p-lg rounded-xl shadow-sm relative overflow-hidden flex justify-between items-center">
          <div>
            <p className="text-tertiary font-label-lg text-label-lg mb-1">الإيرادات (مبيعات الباقات)</p>
            <p className="font-headline-md text-headline-md text-on-surface">{formatSyp(Number(stats?.revenue ?? 0))}</p>
          </div>
          <div className="bg-primary-container/20 p-2 rounded-lg text-primary">
            <Icon name="trending_up" />
          </div>
        </div>
      </div>

      <PriceReviewPanel onAddLog={onAddLog} />

      {/* Pending / Active Ads Table */}
      <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm mb-lg">
        <div className="p-md flex justify-between items-center border-b border-border-light">
          <h2 className="font-headline-sm text-headline-sm">أحدث الإعلانات</h2>
          {onOpenAllListings && (
            <button type="button" onClick={onOpenAllListings} data-testid="open-all-listings"
              className="inline-flex items-center gap-1 min-h-[44px] px-sm text-body-sm font-bold text-primary dark:text-primary-container">
              كل الإعلانات والبحث <Icon name="chevron_left" className="text-[18px]" />
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-surface-container-low text-tertiary text-label-sm border-b border-border-light">
              <tr>
                <th className="p-md font-medium">اسم الإعلان</th>
                <th className="p-md font-medium">الفئة</th>
                <th className="p-md font-medium text-center">الحالة</th>
                <th className="p-md font-medium text-center">الفحص</th>
                <th className="p-md font-medium text-center">إجراءات</th>
                <th className="p-md font-medium">تاريخ النشر</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light text-body-sm">
              {listings.map(l => (
                <tr key={l.id} className="hover:bg-surface-container-lowest transition-colors">
                  <td className="p-md font-bold">{l.title || `${l.make} ${l.model}`}</td>
                  <td className="p-md">{l.body_type || 'سيدان'}</td>
                  <td className="p-md text-center">
                    {l.status === 'active' ? (
                      <span className="bg-green-500 text-white px-3 py-0.5 rounded text-[11px] font-bold">فعال</span>
                    ) : l.status === 'pending' ? (
                      <span className="bg-orange-500 text-white px-3 py-0.5 rounded text-[11px] font-bold">بانتظار الموافقة</span>
                    ) : l.status === 'rejected' ? (
                      <span className="bg-red-500 text-white px-3 py-0.5 rounded text-[11px] font-bold" title={l.reject_reason || undefined}>مرفوض</span>
                    ) : (
                      <span className="bg-gray-400 text-white px-3 py-0.5 rounded text-[11px] font-bold">غير فعال</span>
                    )}
                  </td>
                  <td className="p-md text-center">
                    <button
                      type="button"
                      data-testid="toggle-inspected"
                      aria-pressed={!!l.inspected_at}
                      onClick={() => onToggleInspected(l.id, !l.inspected_at)}
                      title={l.inspected_at ? `فُحصت في ${new Date(l.inspected_at).toLocaleDateString('ar-SY-u-nu-latn')}، اضغط لإلغاء الشارة` : 'تأكدتَ من فحص السيارة؟ اضغط لإضافة شارة «مفحوصة»'}
                      className={`inline-flex items-center gap-1 min-h-[44px] px-sm rounded-lg text-label-sm font-bold whitespace-nowrap border transition-colors ${l.inspected_at ? 'bg-secondary-container text-on-secondary-container border-transparent' : 'border-border-light text-text-muted hover:text-on-surface'}`}
                    >
                      <Icon name="verified" className="text-[16px]" fill={!!l.inspected_at} />
                      {l.inspected_at ? 'مفحوصة' : 'غير مفحوصة'}
                    </button>
                  </td>
                  <td className="p-md text-center">
                    <div className="flex items-center justify-center gap-2">
                      {l.status === 'pending' ? (
                        <button onClick={() => onToggleListing(l.id, l.status)} className="bg-green-500 text-white px-2 py-1 rounded text-[10px] hover:bg-green-600 transition-colors" title="قبول الإعلان">
                          قبول
                        </button>
                      ) : (
                        <button onClick={() => onToggleListing(l.id, l.status)} className="p-1 text-tertiary hover:text-primary transition-colors" title="تغيير الحالة">
                          <Icon name={l.status === 'active' ? 'block' : 'check_circle'} className="text-sm" />
                        </button>
                      )}
                      <button onClick={() => onDeleteListing(l.id)} className="p-1 text-tertiary hover:text-error transition-colors" title="حذف">
                        <Icon name="delete" className="text-sm" />
                      </button>
                    </div>
                  </td>
                  <td className="p-md text-tertiary">{new Date(l.created_at).toLocaleDateString('ar-SY-u-nu-latn')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Wallet Topups */}
      <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm">
        <div className="p-md flex justify-between items-center border-b border-border-light">
          <h2 className="font-headline-sm text-headline-sm">طلبات شحن المحفظة المعلقة</h2>
          {overdue > 0 && (
            <span className="inline-flex items-center gap-1 text-label-sm font-bold text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200 px-sm py-1 rounded-full" data-testid="overdue-topups">
              <Icon name="warning" className="text-[16px]" />
              {overdue} {overdue === 1 ? 'طلب' : 'طلبات'} منذ أكثر من {OVERDUE_DAYS} أيام
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-surface-container-low text-tertiary text-label-sm border-b border-border-light">
              <tr>
                <th className="p-md font-medium">المستخدم</th>
                <th className="p-md font-medium">المبلغ</th>
                <th className="p-md font-medium">طريقة الدفع</th>
                <th className="p-md font-medium">تاريخ الطلب</th>
                <th className="p-md font-medium">الإيصال</th>
                <th className="p-md font-medium text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light text-body-sm">
              {pendingTxs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-md text-center text-tertiary">لا توجد طلبات معلقة</td>
                </tr>
              ) : (
                pendingTxs.map(tx => {
                  const days = pendingDays(tx.created_at);
                  const late = days > OVERDUE_DAYS;
                  return (
                  <tr key={tx.id} data-overdue={late || undefined}
                    className={late ? 'bg-amber-50 dark:bg-amber-900/20 border-s-4 border-amber-500' : 'hover:bg-surface-container-lowest transition-colors'}>
                    <td className="p-md font-bold">{tx.users?.name || 'مستخدم غير معروف'} <br/><span className="text-[11px] text-tertiary">{tx.users?.phone}</span></td>
                    <td className="p-md text-orange-500 font-bold">{formatSyp(Number(tx.amount))}</td>
                    <td className="p-md">{methodName(tx.method)}</td>
                    <td className="p-md text-tertiary">
                      {new Date(tx.created_at).toLocaleDateString('ar-SY-u-nu-latn')}
                      {late && <span className="block text-[11px] font-bold text-amber-800 dark:text-amber-200">بانتظار منذ {days} {days <= 10 ? 'أيام' : 'يوماً'}</span>}
                    </td>
                    <td className="p-md">
                      {tx.receipt_key ? <ReceiptButton receiptKey={tx.receipt_key} className="text-xs font-bold" /> : <span className="text-tertiary text-xs">بدون إيصال</span>}
                    </td>
                    <td className="p-md text-center">
                      <button onClick={() => onApproveTransaction(tx.id, tx.user_id, tx.amount)} className="bg-green-500 text-white px-md py-xs rounded hover:bg-green-600 transition-colors font-bold text-xs shadow-sm">
                        تأكيد الشحن
                      </button>
                      {onRejectTransaction && (
                        <button onClick={() => onRejectTransaction(tx.id)} className="ms-xs bg-red-500 text-white px-md py-xs rounded hover:bg-red-600 transition-colors font-bold text-xs shadow-sm">
                          رفض
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
