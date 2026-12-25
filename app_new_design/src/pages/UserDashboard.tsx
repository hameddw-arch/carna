import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { fetchUserListings, deleteListing, updateListingStatus, fetchMyLivePromotions, type LivePromotion } from '../lib/queries/index';
import { supabase } from '../lib/supabase';
import PromoteListingDialog from '../components/PromoteListingDialog';
import { formatKm, formatPrice } from '../lib/format';
import Icon from '../components/Icon';

export default function UserDashboard() {
  const { user, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState('الكل');
  const [listings, setListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const LIMIT = 10;
  // P2-03: live «مستعجل» / «مميز» per listing, the wallet balance, and the listing being promoted.
  const [promos, setPromos] = useState<LivePromotion[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [promoting, setPromoting] = useState<any | null>(null);
  const closePromote = useCallback(() => setPromoting(null), []);

  const listingIdsKey = listings.map(l => l.id).join(',');
  // Keyed by the account id, not the `user` object: a refreshed profile must not reload the page.
  const userId = user?.id;
  useEffect(() => {
    if (!userId || !listingIdsKey) { setPromos([]); return; }
    let alive = true;
    fetchMyLivePromotions(userId, listingIdsKey.split(','))
      .then(p => { if (alive) setPromos(p); })
      .catch(err => console.warn('promotions:', err));
    return () => { alive = false; };
  }, [userId, listingIdsKey]);

  useEffect(() => {
    if (!userId) return;
    supabase.from('users').select('wallet_balance').eq('id', userId).single()
      .then(({ data }) => setBalance(data ? Number(data.wallet_balance) || 0 : null));
  }, [userId]);

  const liveUntil = (listingId: string, type: 'urgent' | 'pinned') =>
    promos.filter(p => p.listing_id === listingId && p.type === type)
      .map(p => p.ends_at).sort().at(-1) ?? null;

  const loadListings = async (currentOffset: number, reset = false) => {
    if (!user) return;
    try {
      if (reset) setLoading(true);
      else setLoadingMore(true);

      const statusFilter = activeTab === 'الكل' ? 'all' : (activeTab === 'النشطة' ? 'active' : 'sold');
      const data = await fetchUserListings(user.id, currentOffset, LIMIT, statusFilter);
      
      if (reset) {
        setListings(data.listings);
      } else {
        setListings(prev => [...prev, ...data.listings]);
      }
      setTotalCount(data.count);
    } catch (error) {
      console.error('Error fetching listings:', error);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    setOffset(0);
    loadListings(0, true);
    // Reload only when the account or tab changes; `loadListings` is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, activeTab]);

  const handleLoadMore = () => {
    const newOffset = offset + LIMIT;
    setOffset(newOffset);
    loadListings(newOffset, false);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا الإعلان نهائياً؟')) return;
    try {
      await deleteListing(id);
      setListings(prev => prev.filter(l => l.id !== id));
    } catch (error) {
      console.error('Error deleting listing:', error);
      alert('حدث خطأ أثناء الحذف.');
    }
  };

  const handleMarkSold = async (id: string) => {
    try {
      await updateListingStatus(id, 'sold');
      setListings(prev => prev.map(l => l.id === id ? { ...l, status: 'sold' } : l));
    } catch (error) {
      console.error('Error updating status:', error);
      alert('حدث خطأ أثناء تحديث الحالة.');
    }
  };

  if (authLoading) return <div className="p-xl text-center">جاري التحميل...</div>;
  if (!user) return <div className="p-xl text-center">الرجاء تسجيل الدخول</div>;

  // For total count summary we rely on what's fetched or another query, but for now we'll use state count
  // Note: activeCount and soldCount may not be fully accurate if not all loaded, but for now we'll just show the totalCount for active tab
  const activeCount = activeTab === 'النشطة' ? totalCount : listings.filter(l => l.status === 'active').length;
  const soldCount = activeTab === 'المباعة' ? totalCount : listings.filter(l => l.status === 'sold').length;
  const totalViews = listings.reduce((acc, l) => acc + (l.views || 0), 0);
  
  const hasMore = listings.length < totalCount;
  
  return (
    <DashboardLayout>
      <main className="py-4 md:py-lg px-4 md:px-md lg:px-xl w-full">


        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-md mb-lg">
          <div>
            <h1 className="font-headline-lg text-headline-lg font-black text-on-surface">إعلاناتي</h1>
            <p className="text-tertiary font-body-md">إدارة وتتبع أداء سياراتك المعروضة للبيع</p>
          </div>
          <Link to="/post-ad" className="flex items-center gap-xs bg-primary-container text-on-primary-container px-lg py-md rounded-lg font-label-lg font-bold transition-all active:scale-95 shadow-sm">
            <Icon name="add_circle" />
            أضف إعلان جديد
          </Link>
        </div>

        {/* Stats Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-md mb-xl">
          <div className="bg-surface-white border border-border-light rounded-xl p-md flex items-center justify-between">
            <div>
              <p className="text-tertiary font-label-lg mb-xs">إعلانات نشطة</p>
              <h4 className="text-headline-md font-black text-on-surface">{activeCount}</h4>
            </div>
            <div className="w-12 h-12 rounded-lg bg-success-container flex items-center justify-center text-on-success-container">
              <Icon name="check_circle" />
            </div>
          </div>
          <div className="bg-surface-white border border-border-light rounded-xl p-md flex items-center justify-between">
            <div>
              <p className="text-tertiary font-label-lg mb-xs">إعلانات مباعة</p>
              <h4 className="text-headline-md font-black text-on-surface">{soldCount}</h4>
            </div>
            <div className="w-12 h-12 rounded-lg bg-surface-container flex items-center justify-center text-tertiary">
              <Icon name="draft" />
            </div>
          </div>
          <div className="bg-surface-white border border-border-light rounded-xl p-md flex items-center justify-between">
            <div>
              <p className="text-tertiary font-label-lg mb-xs">إجمالي المشاهدات</p>
              <h4 className="text-headline-md font-black text-on-surface">{totalViews || 0}</h4>
            </div>
            <div className="w-12 h-12 rounded-lg bg-secondary-container/10 flex items-center justify-center text-secondary-bright">
              <Icon name="visibility" />
            </div>
          </div>
        </div>

        {/* Filter & List Header */}
        <div className="flex justify-between items-center mb-md border-b border-border-light pb-sm">
          <div className="flex gap-md">
            <button 
              className={`font-label-lg pb-sm transition-colors ${activeTab === 'الكل' ? 'text-primary border-b-2 border-primary' : 'text-tertiary hover:text-primary'}`}
              onClick={() => setActiveTab('الكل')}
            >
              الكل ({activeTab === 'الكل' ? totalCount : listings.length})
            </button>
            <button 
              className={`font-label-lg pb-sm transition-colors ${activeTab === 'النشطة' ? 'text-primary border-b-2 border-primary' : 'text-tertiary hover:text-primary'}`}
              onClick={() => setActiveTab('النشطة')}
            >
              النشطة
            </button>
            <button 
              className={`font-label-lg pb-sm transition-colors ${activeTab === 'المباعة' ? 'text-primary border-b-2 border-primary' : 'text-tertiary hover:text-primary'}`}
              onClick={() => setActiveTab('المباعة')}
            >
              المباعة
            </button>
          </div>
          <div className="flex items-center gap-xs text-tertiary cursor-pointer hover:text-on-surface transition-colors">
            <Icon name="filter_list" className="text-[20px]" />
            <span className="font-label-sm">تصفية</span>
          </div>
        </div>

        {/* Ads List */}
        <div className="space-y-md">
          {loading ? (
            <div className="p-xl text-center">جاري تحميل الإعلانات...</div>
          ) : listings.length > 0 ? (
            <>
              {listings.map(listing => (
                <div key={listing.id} className={`bg-surface-white border border-border-light rounded-xl overflow-hidden hover:border-accent-yellow transition-all flex flex-col md:flex-row ${listing.status === 'sold' ? 'opacity-80 grayscale' : ''}`}>
                  <div className="md:w-64 h-48 md:h-auto relative overflow-hidden">
                    <img alt={listing.title} className="w-full h-full object-cover" src={listing.image} />
                    {listing.status === 'active' && (
                      <div className="absolute top-3 right-3 bg-green-500 text-white px-xs py-[2px] rounded text-[12px] font-bold">نشط</div>
                    )}
                    {listing.status === 'sold' && (
                      <div className="absolute top-3 right-3 bg-tertiary dark:bg-[#5e5e5e] text-white px-xs py-[2px] rounded text-[12px] font-bold">مباع</div>
                    )}
                    {listing.status === 'pending' && (
                      <div className="absolute top-3 right-3 bg-accent-yellow text-black px-xs py-[2px] rounded text-[12px] font-bold">بانتظار المراجعة</div>
                    )}
                    {listing.status === 'rejected' && (
                      <div className="absolute top-3 right-3 bg-error text-white px-xs py-[2px] rounded text-[12px] font-bold">مرفوض</div>
                    )}
                  </div>
                  <div className="flex-1 p-md flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-xs">
                        <h3 className={`font-headline-sm text-headline-sm font-bold ${listing.status === 'sold' ? 'text-tertiary' : 'text-on-surface'}`}>
                          {listing.title || `${listing.make} ${listing.model} ${listing.year}`}
                        </h3>
                        <span className={`font-headline-sm text-headline-sm font-black ${listing.status === 'sold' ? 'text-tertiary' : 'text-on-surface'}`}>
                          {formatPrice(listing.price, listing.price_currency)}
                        </span>
                      </div>
                      {listing.status === 'active' && (liveUntil(listing.id, 'urgent') || liveUntil(listing.id, 'pinned')) && (
                        <div className="flex flex-wrap gap-xs mb-xs">
                          {liveUntil(listing.id, 'pinned') && (
                            <span className="inline-flex items-center gap-1 bg-text-primary text-accent-yellow dark:bg-black px-xs py-[2px] rounded text-[12px] font-bold">
                              <Icon name="star" className="text-[14px]" fill />
                              مميز حتى {new Date(liveUntil(listing.id, 'pinned')!).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}
                            </span>
                          )}
                          {liveUntil(listing.id, 'urgent') && (
                            <span className="inline-flex items-center bg-accent-yellow text-black px-xs py-[2px] rounded text-[12px] font-bold">
                              مستعجل حتى {new Date(liveUntil(listing.id, 'urgent')!).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}
                            </span>
                          )}
                        </div>
                      )}
                      <div className={`flex items-center gap-md font-body-sm mb-md ${listing.status === 'sold' ? 'text-tertiary/60' : 'text-tertiary'}`}>
                        <span className="flex items-center gap-1"><Icon name="calendar_today" className="text-[16px]" /> {listing.year}</span>
                        <span className="flex items-center gap-1"><Icon name="speed" className="text-[16px]" /> {formatKm(listing.km)}</span>
                        <span className="flex items-center gap-1"><Icon name="location_on" className="text-[16px]" /> {listing.city}</span>
                      </div>
                      {listing.status === 'rejected' && (
                        <div role="note" data-testid="listing-reject-reason" className="mb-md rounded-lg border border-error/40 bg-error/5 p-sm text-body-sm text-on-surface">
                          <p className="font-bold text-error">سبب الرفض: <span className="font-normal text-on-surface break-words">{listing.reject_reason || 'لم يُذكر سبب.'}</span></p>
                          <p className="text-text-muted mt-1">عدّل الإعلان وسيعود للمراجعة تلقائياً.</p>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-sm pt-md border-t border-border-light">
                      <span className={listing.status === 'sold' ? 'text-tertiary/60 font-body-sm' : 'text-tertiary font-body-sm'}>
                        نشر في: {listing.created_at ? new Date(listing.created_at).toLocaleDateString('ar-EG') : 'غير محدد'}
                      </span>
                      <div className="flex flex-wrap gap-xs mt-2 sm:mt-0">
                        <Link to={`/car/${listing.id}`} className="flex items-center gap-1 px-md py-xs border border-border-light rounded-lg hover:bg-surface-container transition-all">
                          <Icon name="visibility" className="text-[18px]" />
                          عرض التفاصيل
                        </Link>
                        {listing.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => setPromoting(listing)}
                            className="flex items-center gap-1 px-md py-xs min-h-10 bg-primary-container text-on-primary-container rounded-lg font-bold transition-all active:scale-95"
                          >
                            <Icon name="campaign" className="text-[18px]" />
                            روّج إعلانك
                          </button>
                        )}
                        {listing.status === 'active' && (
                          <Link to={`/edit-ad/${listing.id}`} className="flex items-center gap-1 px-md py-xs border border-border-light rounded-lg hover:bg-surface-container transition-all">
                            <Icon name="edit" className="text-[18px]" />
                            تعديل
                          </Link>
                        )}
                        {/* Only admins can (re)activate a listing (server guard), so owners can only mark it sold */}
                        {listing.status === 'active' && (
                          <button
                            onClick={() => handleMarkSold(listing.id)}
                            className="flex items-center gap-1 px-md py-xs border border-border-light rounded-lg transition-all hover:bg-tertiary dark:hover:bg-[#5e5e5e] hover:text-white"
                          >
                            <Icon name="sell" className="text-[18px]" />
                            تحديد كمباع
                          </button>
                        )}
                        
                        <button 
                          onClick={() => handleDelete(listing.id)}
                          className="flex items-center justify-center w-10 h-10 border border-border-light rounded-lg text-error hover:bg-error-container/20 transition-all"
                          title="حذف"
                        >
                          <Icon name="delete" className="text-[20px]" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              
              {hasMore && (
                <div className="flex justify-center pt-md">
                  <button 
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="flex items-center gap-2 px-xl py-sm bg-surface-container text-primary font-bold rounded-full hover:bg-surface-container-highest transition-colors disabled:opacity-50"
                  >
                    {loadingMore ? (
                      <>
                        <Icon name="progress_activity" className="animate-spin text-[20px]" />
                        جاري التحميل...
                      </>
                    ) : (
                      <>
                        <Icon name="expand_more" className="text-[20px]" />
                        عرض المزيد
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="p-xl text-center font-bold text-tertiary">لا توجد إعلانات مطابقة</div>
          )}
        </div>

      </main>
      {promoting && (
        <PromoteListingDialog
          listingId={promoting.id}
          listingTitle={promoting.title || `${promoting.make} ${promoting.model} ${promoting.year}`}
          balance={balance}
          state={{
            bumpedAt: promoting.bumped_at,
            urgentUntil: liveUntil(promoting.id, 'urgent'),
            pinnedUntil: liveUntil(promoting.id, 'pinned'),
          }}
          onClose={closePromote}
          onPurchased={(type, res) => {
            setBalance(res.balance);
            if (type === 'bump') {
              const now = new Date().toISOString();
              setListings(prev => prev.map(l => l.id === promoting.id ? { ...l, bumped_at: now } : l));
              setPromoting((p: any) => p && { ...p, bumped_at: now });
            } else if (user) {
              fetchMyLivePromotions(user.id, listings.map(l => l.id)).then(setPromos).catch(console.warn);
            }
          }}
        />
      )}
    </DashboardLayout>
  );
}
