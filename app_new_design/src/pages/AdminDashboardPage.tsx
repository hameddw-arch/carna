import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchAdminStats,
  fetchAllListingsForAdmin,
  updateListingStatus,
  setListingInspected,
  deleteListing,
  fetchPendingTransactions,
  approveTransaction,
  rejectTransaction,
  fetchAllServicesForAdmin,
  updateServiceStatus,
  deleteService,
  fetchAdminLogs,
  insertAdminLog,
  fetchAllReviewsForAdmin,
  deleteReview,
  fetchGovernorates,
  addGovernorate,
  toggleGovernorate,
  deleteGovernorate,
  fetchSystemSettings,
  updateSystemSetting,
  fetchAllUsers,
  toggleUserAdmin,
  toggleUserBan,
  fetchPendingWorkshops,
  approveWorkshop,
  rejectWorkshop,
  fetchCampaignsForReview,
  setServiceVerified
} from '../lib/queries/index';
import logoDark from '../assets/carna-logo.svg';
import { DashboardTabContent } from './admin/DashboardTabContent';
import { SettingsTabContent } from './admin/SettingsTabContent';
import { PlansTabContent } from './admin/PlansTabContent';
import { LogsTabContent } from './admin/LogsTabContent';
import { ReviewsTabContent } from './admin/ReviewsTabContent';
import { WorkshopsTabContent } from './admin/WorkshopsTabContent';
import { WorkshopApprovalsTabContent } from './admin/WorkshopApprovalsTabContent';
import { UsersTabContent } from './admin/UsersTabContent';
import { AnalyticsTabContent } from './admin/AnalyticsTabContent';
import { PromotionsReviewTabContent } from './admin/PromotionsReviewTabContent';
import { AdminStatsPanel } from './admin/AdminStatsPanel';
import { AdInquiriesTabContent } from './admin/AdInquiriesTabContent';
import { RentalOfficesTabContent } from './admin/RentalOfficesTabContent';
import { countNewAdInquiries } from '../lib/queries/adInquiries';
import { ListingReportsTabContent } from './admin/ListingReportsTabContent';
import { countOpenListingReports } from '../lib/queries/listingReports';
import Icon from '../components/Icon';
import { AdminListingsTabContent } from './admin/AdminListingsTabContent';
import { BroadcastTabContent } from './admin/BroadcastTabContent';
import { WalletHistoryTabContent } from './admin/WalletHistoryTabContent';
import { StaticPagesTabContent } from './admin/StaticPagesTabContent';
import { adminReviewListing, countPendingListings } from '../lib/queries/adminTools';

type TabId = 'dashboard' | 'listings' | 'wallet' | 'broadcast' | 'pages' | 'reports' | 'promotions' | 'inquiries' | 'plans' | 'settings' | 'logs' | 'analytics' | 'reviews' | 'workshops' | 'workshop-approvals' | 'rental-offices' | 'users';

const TABS: { id: TabId; label: string; short: string; icon: string }[] = [
  { id: 'dashboard', label: 'لوحة القيادة', short: 'الرئيسية', icon: 'dashboard' },
  { id: 'listings', label: 'إدارة الإعلانات', short: 'الإعلانات', icon: 'directions_car' },
  { id: 'wallet', label: 'سجل المحفظة', short: 'المحفظة', icon: 'account_balance_wallet' },
  { id: 'reports', label: 'بلاغات الإعلانات', short: 'البلاغات', icon: 'report' },
  { id: 'promotions', label: 'الإعلانات المدفوعة', short: 'المدفوعة', icon: 'campaign' },
  { id: 'inquiries', label: 'طلبات الإعلان', short: 'طلبات الإعلان', icon: 'mail' },
  { id: 'plans', label: 'الأسعار', short: 'الأسعار', icon: 'sell' },
  { id: 'settings', label: 'الإعدادات', short: 'الإعدادات', icon: 'settings' },
  { id: 'workshops', label: 'الورشات', short: 'الورشات', icon: 'handyman' },
  { id: 'workshop-approvals', label: 'طلبات الورشات', short: 'الطلبات', icon: 'pending_actions' },
  { id: 'rental-offices', label: 'مكاتب التأجير', short: 'التأجير', icon: 'directions_car' },
  { id: 'users', label: 'إدارة المستخدمين', short: 'المستخدمون', icon: 'group' },
  { id: 'reviews', label: 'مراجعة التقييمات', short: 'التقييمات', icon: 'star_rate' },
  { id: 'analytics', label: 'التحليلات', short: 'التحليلات', icon: 'analytics' },
  { id: 'broadcast', label: 'إشعار عام', short: 'إشعار عام', icon: 'notifications_active' },
  { id: 'pages', label: 'الصفحات الثابتة', short: 'الصفحات', icon: 'description' },
  { id: 'logs', label: 'سجلات النشاط', short: 'السجلات', icon: 'list_alt' },
];

export default function AdminDashboardPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [listings, setListings] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [pendingTxs, setPendingTxs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  
  const [governorates, setGovernorates] = useState<any[]>([]);
  const [systemSettings, setSystemSettings] = useState<any[]>([]);
  const [newGovName, setNewGovName] = useState('');

  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [pendingWorkshops, setPendingWorkshops] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [pendingCampaigns, setPendingCampaigns] = useState(0);
  const onPendingCount = useCallback((n: number) => setPendingCampaigns(n), []);
  const [newInquiries, setNewInquiries] = useState(0);
  const onNewInquiries = useCallback((n: number) => setNewInquiries(n), []);
  const [openReports, setOpenReports] = useState(0);
  const onOpenReports = useCallback((n: number) => setOpenReports(n), []);
  const [pendingListings, setPendingListings] = useState(0);
  const refreshPendingListings = useCallback(() => { countPendingListings().then(setPendingListings).catch(() => {}); }, []);

  const addLog = async (action: string, type: string, color: string, icon: string) => {
    const newLog = {
      action,
      type,
      color,
      icon
    };
    
    // Optistic UI Update
    setActivityLogs(prev => [{
      id: Date.now(),
      ...newLog,
      users: { name: user?.name || 'Admin' },
      created_at: new Date().toISOString()
    }, ...prev]);

    await insertAdminLog(newLog);
  };

  const handleToggleListing = async (id: string, currentStatus: string) => {
    try {
      // 'expired' takes it off the site; listings_status_check has no 'inactive'.
      const newStatus = currentStatus === 'active' ? 'expired' : 'active';
      if (currentStatus === 'pending') {
        await adminReviewListing(id, true);
        refreshPendingListings();
      } else {
        await updateListingStatus(id, newStatus);
      }
      setListings(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
      addLog(`تغيير حالة إعلان إلى ${newStatus === 'active' ? 'مفعل' : 'معطل'}`, 'edit', 'blue', 'toggle_on');
    } catch (error) {
      console.error('Error toggling listing:', error);
      alert('حدث خطأ أثناء تحديث حالة الإعلان');
    }
  };

  const handleToggleInspected = async (id: string, inspected: boolean) => {
    if (inspected && !window.confirm('ستظهر شارة «مفحوصة» للزوار. هل فُحصت السيارة فعلاً؟')) return;
    try {
      const row = await setListingInspected(id, inspected);
      setListings(prev => prev.map(l => l.id === id ? { ...l, inspected_at: row.inspected_at } : l));
      addLog(inspected ? 'إضافة شارة «مفحوصة» لإعلان' : 'إزالة شارة «مفحوصة» من إعلان', 'edit', 'blue', 'verified');
    } catch (error) {
      console.error('Error toggling inspection:', error);
      alert('حدث خطأ أثناء تحديث حالة الفحص');
    }
  };

  const handleDeleteListing = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا الإعلان نهائياً؟')) return;
    try {
      await deleteListing(id);
      setListings(prev => prev.filter(l => l.id !== id));
      addLog('حذف إعلان', 'delete', 'red', 'delete');
    } catch (error) {
      console.error('Error deleting listing:', error);
      alert('حدث خطأ أثناء حذف الإعلان');
    }
  };

  const handleToggleService = async (id: string, currentStatus: string | boolean) => {
    try {
      const newStatus = (currentStatus === 'active' || currentStatus === true) ? 'inactive' : 'active';
      await updateServiceStatus(id, newStatus);
      setServices(prev => prev.map(s => s.id === id ? { ...s, status: newStatus } : s));
      addLog(`تغيير حالة ورشة إلى ${newStatus === 'active' ? 'مفعلة' : 'معطلة'}`, 'edit', 'blue', 'toggle_on');
    } catch (error) {
      console.error('Error toggling service:', error);
      alert('حدث خطأ أثناء تحديث حالة الورشة');
    }
  };

  const handleDeleteService = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الورشة نهائياً؟')) return;
    try {
      await deleteService(id);
      setServices(prev => prev.filter(s => s.id !== id));
      addLog('حذف ورشة', 'delete', 'red', 'delete');
    } catch (error) {
      console.error('Error deleting service:', error);
      alert('حدث خطأ أثناء حذف الورشة');
    }
  };

  // P2-06: admin_set_service_verified checks is_admin(), saves the note and notifies the owner.
  const handleSetVerified = async (id: string, value: boolean, note: string): Promise<boolean> => {
    try {
      const res = await setServiceVerified(id, value, note);
      setServices(prev => prev.map(s => s.id === id ? { ...s, verified: res.verified, verified_note: res.verified_note, verified_at: res.verified_at } : s));
      const name = services.find(s => s.id === id)?.name ?? 'ورشة';
      addLog(`${value ? 'توثيق' : 'سحب توثيق'} ${name}${note ? `: ${note}` : ''}`, 'edit', value ? 'green' : 'red', 'verified');
      return true;
    } catch (error) {
      console.error('Error setting verification:', error);
      alert('حدث خطأ أثناء تحديث التوثيق');
      return false;
    }
  };

  const handleApproveTransaction = async (txId: string, userId: string, amount: number) => {
    if (!window.confirm('هل تريد تأكيد استلام الحوالة وإضافة الرصيد؟')) return;
    try {
      await approveTransaction(txId, userId, amount);
      setPendingTxs(prev => prev.filter(tx => tx.id !== txId));
      addLog(`تم شحن رصيد بقيمة ${Number(amount).toLocaleString('en-US')} ل.س للمستخدم`, 'add', 'green', 'payments');
      alert('تم تأكيد الحوالة بنجاح وتحديث رصيد المستخدم');
    } catch (error) {
      console.error('Error approving transaction:', error);
      alert('حدث خطأ أثناء تأكيد العملية');
    }
  };

  const handleRejectTransaction = async (txId: string) => {
    const reason = window.prompt('سبب رفض طلب الشحن:');
    if (reason === null) return;
    try {
      await rejectTransaction(txId, reason.trim() || 'لم يتم استلام الحوالة');
      setPendingTxs(prev => prev.filter(tx => tx.id !== txId));
      addLog('رفض طلب شحن محفظة', 'delete', 'red', 'block');
    } catch (error) {
      console.error('Error rejecting transaction:', error);
      alert('حدث خطأ أثناء رفض العملية');
    }
  };

  const handleAddGovernorate = async () => {
    if (!newGovName.trim()) return;
    try {
      const added = await addGovernorate(newGovName.trim());
      setGovernorates(prev => [...prev, added]);
      setNewGovName('');
      addLog(`إضافة محافظة جديدة: ${newGovName}`, 'add', 'green', 'map');
    } catch (error) {
      console.error('Error adding governorate:', error);
      alert('خطأ في إضافة المحافظة. قد تكون موجودة مسبقاً.');
    }
  };

  const handleToggleGovStatus = async (id: string, currentState: boolean, name: string) => {
    try {
      const updated = await toggleGovernorate(id, !currentState);
      setGovernorates(prev => prev.map(g => g.id === id ? updated : g));
      addLog(`تغيير حالة محافظة ${name} إلى ${!currentState ? 'مفعلة' : 'معطلة'}`, 'edit', 'blue', 'map');
    } catch (error) {
      console.error('Error toggling governorate:', error);
      alert('حدث خطأ أثناء تحديث المحافظة');
    }
  };

  const handleDeleteGov = async (id: string, name: string) => {
    if (!window.confirm(`هل أنت متأكد من حذف محافظة ${name}؟`)) return;
    try {
      await deleteGovernorate(id);
      setGovernorates(prev => prev.filter(g => g.id !== id));
      addLog(`حذف محافظة ${name}`, 'delete', 'red', 'delete');
    } catch (error) {
      console.error('Error deleting governorate:', error);
      alert('حدث خطأ أثناء الحذف');
    }
  };

  const handleUpdateSetting = async (key: string, value: any, desc: string) => {
    try {
      const updated = await updateSystemSetting(key, value);
      setSystemSettings(prev => prev.map(s => s.key === key ? updated : s));
      addLog(`تحديث إعدادات: ${desc}`, 'edit', 'blue', 'settings');
    } catch (error) {
      console.error('Error updating setting:', error);
      alert('حدث خطأ أثناء تحديث الإعدادات');
    }
  };

  const handleToggleUserAdmin = async (userId: string, currentIsAdmin: boolean) => {
    try {
      const updated = await toggleUserAdmin(userId, !currentIsAdmin);
      setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, is_admin: updated.is_admin } : u));
      addLog(`${!currentIsAdmin ? 'منح' : 'سحب'} صلاحية الإدارة`, 'edit', 'blue', 'admin_panel_settings');
    } catch (error) {
      alert('حدث خطأ أثناء تحديث الصلاحيات');
    }
  };

  // The server (admin_set_user_banned) checks is_admin; this only asks and updates the row.
  const handleToggleUserBan = async (userId: string, currentIsBanned: boolean) => {
    if (!window.confirm(currentIsBanned ? 'هل تريد رفع الحظر عن هذا المستخدم؟' : 'هل تريد حظر هذا المستخدم؟')) return;
    try {
      const updated = await toggleUserBan(userId, !currentIsBanned);
      setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, is_banned: updated.is_banned } : u));
      addLog(`${!currentIsBanned ? 'حظر' : 'رفع حظر'} مستخدم`, 'edit', !currentIsBanned ? 'red' : 'green', 'block');
    } catch (error) {
      alert('حدث خطأ أثناء تحديث الحظر');
    }
  };

  const handleApproveWorkshop = async (id: string) => {
    try {
      await approveWorkshop(id);
      setPendingWorkshops(prev => prev.filter(w => w.id !== id));
      addLog('قبول طلب تسجيل ورشة', 'add', 'green', 'handyman');
    } catch (error) {
      alert('حدث خطأ أثناء قبول الورشة');
    }
  };

  const handleRejectWorkshop = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من رفض طلب الورشة؟')) return;
    try {
      await rejectWorkshop(id);
      setPendingWorkshops(prev => prev.filter(w => w.id !== id));
      addLog('رفض طلب تسجيل ورشة', 'delete', 'red', 'cancel');
    } catch (error) {
      alert('حدث خطأ أثناء رفض الورشة');
    }
  };

  useEffect(() => {
    Promise.all([
      fetchAdminStats(),
      fetchAllListingsForAdmin(10),
      fetchPendingTransactions(),
      fetchAllServicesForAdmin(),
      fetchAdminLogs(20),
      fetchAllReviewsForAdmin(50),
      fetchGovernorates(),
      fetchSystemSettings(),
      fetchAllUsers(100),
      fetchPendingWorkshops(50),
      fetchCampaignsForReview(true).catch(() => []),
      countNewAdInquiries().catch(() => 0),
      countOpenListingReports().catch(() => 0),
      countPendingListings().catch(() => 0)
    ]).then(([s, l, txs, servs, logs, revs, govs, sets, users, pendWs, campaigns, inquiries, reports, pendL]) => {
      setStats(s);
      setListings(l);
      setPendingTxs(txs);
      setServices(servs);
      setActivityLogs(logs);
      setReviews(revs);
      setGovernorates(govs);
      setSystemSettings(sets);
      setAllUsers(users);
      setPendingWorkshops(pendWs);
      setPendingCampaigns(campaigns.length);
      setNewInquiries(inquiries);
      setOpenReports(reports);
      setPendingListings(pendL);
    }).finally(() => setLoading(false));
  }, []);

  const badgeFor = (id: TabId) => (id === 'workshop-approvals' ? pendingWorkshops.length : id === 'promotions' ? pendingCampaigns : id === 'inquiries' ? newInquiries : id === 'reports' ? openReports : id === 'listings' ? pendingListings : 0);
  const sypPerUsd = (() => {
    const v = Number(systemSettings.find(x => x.key === 'new_syp_per_usd')?.value);
    return Number.isFinite(v) && v > 0 ? v : null;
  })();

  if (authLoading || loading) return <div className="p-xl text-center">جاري التحميل...</div>;
  if (!user || !user.is_admin) return <div className="p-xl text-center">غير مصرح لك بالدخول</div>;

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col">
      
      {/* TopNavBar */}
      <nav className="bg-primary-container w-full sticky top-0 z-50 shadow-sm rtl">
        <div className="flex justify-between items-center h-16 px-gutter max-w-container-max mx-auto">
          <div className="flex items-center gap-md">
            <div className="h-10 flex items-center gap-2">
              <img src={logoDark} alt="CARNA" className="h-8 w-auto" />
            </div>
            <div className="hidden md:flex items-center gap-md mr-10">
              <Link className="text-on-primary-container font-medium hover:opacity-80 active:scale-95 transition-transform" to="/">الرئيسية</Link>
              <Link className="text-on-primary-container font-medium hover:opacity-80 active:scale-95 transition-transform" to="/browse">سوق السيارات</Link>
              <Link className="text-on-primary-container font-medium hover:opacity-80 active:scale-95 transition-transform" to="/workshops">ورشات الصيانة</Link>
            </div>
          </div>
          <div className="flex items-center gap-sm">
            <div className="hidden md:flex items-center bg-white/20 px-sm py-1.5 rounded-lg border border-white/30 w-64 focus-within:border-white focus-within:ring-2 focus-within:ring-white/30 transition-all">
              <Icon name="search" className="text-on-primary-container" />
              <input className="bg-transparent border-none outline-none focus:ring-0 text-body-sm w-full px-xs placeholder-on-primary-container/70 text-on-primary-container" placeholder="البحث..." type="text" />
            </div>
            <button className="relative p-2 text-on-primary-container hover:bg-white/10 transition-colors rounded-full active:scale-95">
              <Icon name="notifications" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-error rounded-full border border-primary-container"></span>
            </button>
            <div className="h-8 w-px bg-on-primary-container/20 mx-xs"></div>
            <div className="flex items-center gap-xs cursor-pointer group">
              <div className="text-left hidden md:block">
                <p className="font-label-lg text-label-lg text-on-primary-container text-right">{user.name || user.phone || user.email}</p>
                <p className="font-label-sm text-label-sm text-on-primary-container/70 text-right">مشرف</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-primary font-bold overflow-hidden border-2 border-white/50">
                {user.avatar_url
                  ? <img alt={user.name || 'المشرف'} className="w-full h-full object-cover" src={user.avatar_url} />
                  : <span>{(user.name || '؟').charAt(0)}</span>}
              </div>
            </div>
          </div>
        </div>
      </nav>

      <div className="flex max-w-container-max mx-auto min-h-[calc(100vh-64px)] w-full rtl">
        {/* Sidebar Navigation */}
        <aside className="hidden md:flex flex-col p-4 gap-6 w-64 border-l border-border-light bg-inverse-surface text-white sticky top-16 h-[calc(100vh-64px)]">
          <div className="flex flex-col gap-1 flex-grow overflow-y-auto">
            {TABS.map(tab => {
              const badge = badgeFor(tab.id);
              return (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)} aria-current={activeTab === tab.id ? 'page' : undefined}
                  className={`flex items-center justify-between gap-xs px-sm py-3 rounded-lg transition-all active:scale-95 ${activeTab === tab.id ? 'text-on-primary-container bg-primary-container font-bold shadow-md' : 'text-white/70 hover:bg-white/10'}`}>
                  <div className="flex items-center gap-xs">
                    <Icon name={tab.icon} />
                    <span className="font-label-lg text-label-lg">{tab.label}</span>
                  </div>
                  {badge > 0 && <span className="bg-error text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{badge}</span>}
                </button>
              );
            })}
          </div>
          <div className="border-t border-white/10 pt-4 flex flex-col gap-1">
            <button
              type="button"
              onClick={async () => { await logout(); navigate('/login'); }}
              className="flex items-center gap-xs px-sm py-3 text-error/80 hover:bg-error/10 transition-all rounded-lg active:scale-95 w-full text-right"
            >
              <Icon name="logout" />
              <span className="font-label-lg text-label-lg">تسجيل الخروج</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="min-w-0 flex-grow p-gutter md:p-lg bg-surface-container-low overflow-x-hidden">
          <header className="mb-lg text-center">
            <h1 className="font-headline-lg text-headline-lg mb-1">لوحة تحكم الإدارة الشاملة - V2</h1>
            <p className="text-body-md text-tertiary">لوحة تحكم الإدارة العامة للسيارات السوري</p>
          </header>

          {/* Mobile: every tab in one scrollable row (the old bottom bar hid half of them). */}
          <nav aria-label="أقسام لوحة الإدارة" className="md:hidden -mx-gutter px-gutter mb-md overflow-x-auto">
            <div className="flex gap-xs w-max">
              {TABS.map(tab => {
                const badge = badgeFor(tab.id);
                return (
                  <button key={tab.id} onClick={() => setActiveTab(tab.id)} aria-current={activeTab === tab.id ? 'page' : undefined}
                    className={`relative flex items-center gap-1 px-sm min-h-[44px] rounded-full border text-body-sm whitespace-nowrap ${activeTab === tab.id ? 'bg-primary-container text-on-primary-container border-primary-container font-bold' : 'bg-surface text-text-muted border-border-light'}`}>
                    <Icon name={tab.icon} className="text-[18px]" />
                    {tab.short}
                    {badge > 0 && <span className="bg-error text-white text-[10px] font-bold px-1.5 rounded-full">{badge}</span>}
                  </button>
                );
              })}
            </div>
          </nav>

          {activeTab === 'dashboard' && <AdminStatsPanel sypPerUsd={sypPerUsd} />}

          {activeTab === 'dashboard' && (
            <DashboardTabContent
              stats={stats}
              listings={listings}
              pendingTxs={pendingTxs}
              onToggleListing={handleToggleListing}
              onToggleInspected={handleToggleInspected}
              onDeleteListing={handleDeleteListing}
              onApproveTransaction={handleApproveTransaction}
              onRejectTransaction={handleRejectTransaction}
              onAddLog={addLog}
              onOpenAllListings={() => setActiveTab('listings')}
            />
          )}

          {activeTab === 'listings' && (
            <AdminListingsTabContent onAddLog={addLog} onPendingChange={refreshPendingListings} />
          )}

          {activeTab === 'wallet' && <WalletHistoryTabContent />}

          {activeTab === 'broadcast' && <BroadcastTabContent onAddLog={addLog} />}

          {activeTab === 'pages' && <StaticPagesTabContent onAddLog={addLog} />}

          {activeTab === 'settings' && (
            <SettingsTabContent
              systemSettings={systemSettings}
              governorates={governorates}
              newGovName={newGovName}
              onNewGovNameChange={setNewGovName}
              onAddGovernorate={handleAddGovernorate}
              onToggleGovStatus={handleToggleGovStatus}
              onDeleteGov={handleDeleteGov}
              onUpdateSetting={handleUpdateSetting}
              onAddLog={addLog}
            />
          )}

          {activeTab === 'promotions' && (
            <PromotionsReviewTabContent onAddLog={addLog} onPendingCount={onPendingCount} />
          )}

          {activeTab === 'rental-offices' && (
            <RentalOfficesTabContent onAddLog={addLog} />
          )}

          {activeTab === 'reports' && (
            <ListingReportsTabContent onAddLog={addLog} onOpenCount={onOpenReports} />
          )}

          {activeTab === 'inquiries' && (
            <AdInquiriesTabContent onAddLog={addLog} onNewCount={onNewInquiries} />
          )}

          {activeTab === 'plans' && (
            <PlansTabContent onAddLog={addLog} />
          )}

          {activeTab === 'logs' && (
            <LogsTabContent activityLogs={activityLogs} />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsTabContent />
          )}

          {activeTab === 'workshops' && (
            <WorkshopsTabContent
              workshops={services}
              onToggleWorkshop={handleToggleService}
              onDeleteWorkshop={handleDeleteService}
              onSetVerified={handleSetVerified}
              onAddLog={addLog}
            />
          )}

          {activeTab === 'reviews' && (
            <ReviewsTabContent
              reviews={reviews}
              onDeleteReview={async (id: string) => {
                if (window.confirm('هل أنت متأكد من حذف هذا التقييم المخالف؟')) {
                  try {
                    await deleteReview(id);
                    setReviews(prev => prev.filter(rev => rev.id !== id));
                    addLog('حذف تقييم مخالف', 'delete', 'red', 'delete');
                  } catch {
                    alert('فشل الحذف');
                  }
                }
              }}
            />
          )}

          {activeTab === 'workshop-approvals' && (
            <WorkshopApprovalsTabContent
              pendingWorkshops={pendingWorkshops}
              onApproveWorkshop={handleApproveWorkshop}
              onRejectWorkshop={handleRejectWorkshop}
              onAddLog={addLog}
            />
          )}

          {activeTab === 'users' && (
            <UsersTabContent
              allUsers={allUsers}
              userSearch={userSearch}
              onUserSearchChange={setUserSearch}
              onToggleUserAdmin={handleToggleUserAdmin}
              onToggleUserBan={handleToggleUserBan}
              onAddLog={addLog}
            />
          )}

        </main>
      </div>

    </div>
  );
}
