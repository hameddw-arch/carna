import { formatPrice } from '../../lib/format';
import { useEffect, useState } from 'react';
import {
  fetchPopularListings,
  fetchSearchAnalytics,
  fetchUserEngagementMetrics,
  fetchFilterUsageAnalytics
} from '../../lib/queries/analytics';
import { TrendingUp, BarChart3, Users, Eye, Search, Sliders } from 'lucide-react';

interface Listing {
  id: string;
  title: string;
  make: string;
  model?: string;
  price: number;
  price_currency?: string | null;
  views: number;
}

interface SearchTerm {
  search_term: string;
  count: number;
}

interface FilterEvent {
  filter_type: string;
  filter_value: string;
  count: number;
}

export function AnalyticsTabContent() {
  const [popularListings, setPopularListings] = useState<Listing[]>([]);
  const [searchAnalytics, setSearchAnalytics] = useState<SearchTerm[]>([]);
  const [filterAnalytics, setFilterAnalytics] = useState<FilterEvent[]>([]);
  const [metrics, setMetrics] = useState({
    totalUsers: 0,
    activeListings: 0,
    totalViews: 0,
    avgViewsPerListing: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAnalytics = async () => {
      try {
        const [popular, searches, filters, engagementMetrics] = await Promise.all([
          fetchPopularListings(10),
          fetchSearchAnalytics(10),
          fetchFilterUsageAnalytics(),
          fetchUserEngagementMetrics()
        ]);

        setPopularListings(popular);
        setSearchAnalytics(searches);
        setFilterAnalytics(filters);
        setMetrics(engagementMetrics);
      } catch (error) {
        console.error('Error loading analytics:', error);
      } finally {
        setLoading(false);
      }
    };

    loadAnalytics();
  }, []);

  return (
    <div className="space-y-6">
      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-white p-4 rounded-xl border border-border-light">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-tertiary font-semibold">المستخدمون</p>
              <p className="text-3xl font-bold text-on-surface mt-2">{metrics.totalUsers}</p>
            </div>
            <Users className="w-8 h-8 text-tertiary" />
          </div>
        </div>

        <div className="bg-surface-white p-4 rounded-xl border border-border-light">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-tertiary font-semibold">الإعلانات النشطة</p>
              <p className="text-3xl font-bold text-on-surface mt-2">{metrics.activeListings}</p>
            </div>
            <BarChart3 className="w-8 h-8 text-tertiary" />
          </div>
        </div>

        <div className="bg-surface-white p-4 rounded-xl border border-border-light">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-tertiary font-semibold">إجمالي المشاهدات</p>
              <p className="text-3xl font-bold text-on-surface mt-2">{metrics.totalViews.toLocaleString('en-US')}</p>
            </div>
            <Eye className="w-8 h-8 text-tertiary" />
          </div>
        </div>

        <div className="bg-surface-white p-4 rounded-xl border border-border-light">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-tertiary font-semibold">متوسط المشاهدات</p>
              <p className="text-3xl font-bold text-on-surface mt-2">{metrics.avgViewsPerListing}</p>
            </div>
            <TrendingUp className="w-8 h-8 text-tertiary" />
          </div>
        </div>
      </div>

      {/* Popular Listings */}
      <div className="bg-surface-white rounded-xl border border-border-light p-4">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Eye className="w-5 h-5 text-tertiary" />
          الإعلانات الأكثر مشاهدة
        </h3>
        {loading ? (
          <p className="text-tertiary">جاري التحميل...</p>
        ) : popularListings.length === 0 ? (
          <p className="text-tertiary">لا توجد بيانات</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-light bg-surface-container-low text-tertiary">
                  <th className="text-right p-2">الاسم</th>
                  <th className="text-right p-2">الماركة</th>
                  <th className="text-right p-2">السعر</th>
                  <th className="text-center p-2">المشاهدات</th>
                </tr>
              </thead>
              <tbody>
                {popularListings.map(listing => (
                  <tr key={listing.id} className="border-b border-border-light hover:bg-surface-container-lowest">
                    <td className="p-2 font-medium">{listing.title}</td>
                    <td className="p-2">{listing.make}</td>
                    <td className="p-2" dir="ltr">{formatPrice(listing.price, listing.price_currency)}</td>
                    <td className="p-2 text-center">
                      <span className="bg-surface-container-highest text-on-surface px-2 py-1 rounded text-xs font-semibold">
                        {listing.views}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Search Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-surface-white rounded-xl border border-border-light p-4">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Search className="w-5 h-5 text-tertiary" />
            أكثر المصطلحات البحثية
          </h3>
          {loading ? (
            <p className="text-tertiary">جاري التحميل...</p>
          ) : searchAnalytics.length === 0 ? (
            <p className="text-tertiary">لا توجد بيانات</p>
          ) : (
            <div className="space-y-2">
              {searchAnalytics.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between p-2 bg-surface-container-low rounded">
                  <span className="text-sm font-medium text-on-surface">{item.search_term}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 bg-surface-container-highest rounded-full h-2">
                      <div
                        className="bg-primary-container h-2 rounded-full"
                        style={{
                          width: `${Math.min(100, (item.count / Math.max(...searchAnalytics.map(s => s.count), 1)) * 100)}%`
                        }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-on-surface w-8 text-right">
                      {item.count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Filter Usage Analytics */}
        <div className="bg-surface-white rounded-xl border border-border-light p-4">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-tertiary" />
            استخدام المرشحات
          </h3>
          {loading ? (
            <p className="text-tertiary">جاري التحميل...</p>
          ) : filterAnalytics.length === 0 ? (
            <p className="text-tertiary">لا توجد بيانات</p>
          ) : (
            <div className="space-y-2">
              {filterAnalytics.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between p-2 bg-surface-container-low rounded text-sm">
                  <div className="flex flex-col">
                    <span className="font-medium text-on-surface">{item.filter_type}</span>
                    <span className="text-xs text-tertiary">{item.filter_value}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-20 bg-surface-container-highest rounded-full h-2">
                      <div
                        className="bg-primary-container h-2 rounded-full"
                        style={{
                          width: `${Math.min(100, (item.count / Math.max(...filterAnalytics.map(f => f.count), 1)) * 100)}%`
                        }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-on-surface w-6 text-right">
                      {item.count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Notes */}
      <div className="bg-surface-white border border-border-light rounded-xl p-4">
        <h4 className="font-semibold text-on-surface mb-2">ملاحظات التحليلات</h4>
        <ul className="text-sm text-tertiary space-y-1">
          <li>• المشاهدات: تُحدَّث تلقائياً عند زيارة صفحة الإعلان</li>
          <li>• البحث: تُسجَّل جميع عمليات البحث والمصطلحات المستخدمة</li>
          <li>• المرشحات: تُتبع استخدام جميع خيارات التصفية (السعر، الماركة، إلخ)</li>
          <li>• يتم تحديث البيانات في الوقت الفعلي</li>
        </ul>
      </div>
    </div>
  );
}
