
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import Header from './components/Header';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import InstallPrompt from './components/InstallPrompt';
import PushNotifier from './components/PushNotifier';
import AdminRoute from './components/AdminRoute';
import './App.css';

const LoadingPage = () => <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;

// P1-16: every page except HomePage loads on demand.
const BrowseCarsPage = lazy(() => import('./pages/BrowseCarsPage'));
const CarDetailPage = lazy(() => import('./pages/CarDetailPage'));
const WorkshopsDirectoryPage = lazy(() => import('./pages/WorkshopsDirectoryPage'));
const SubscriptionPlansPage = lazy(() => import('./pages/SubscriptionPlansPage'));
const AboutCARNAPage = lazy(() => import('./pages/AboutCARNAPageNew'));
const Login = lazy(() => import('./pages/Login'));
const Contact = lazy(() => import('./pages/Contact'));
const AdvertisePage = lazy(() => import('./pages/AdvertisePage'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const NotFound = lazy(() => import('./pages/NotFound'));
const CarComparisonPage = lazy(() => import('./pages/CarComparisonPage'));
const InspectionPage = lazy(() => import('./pages/InspectionPage'));
const PostAdPage = lazy(() => import('./pages/PostAdPage'));
const EditAdPage = lazy(() => import('./pages/EditAdPage'));
const UserDashboard = lazy(() => import('./pages/UserDashboard'));
const WalletPage = lazy(() => import('./pages/WalletPage'));
const AdsDashboardPage = lazy(() => import('./pages/AdsDashboardPage'));
const WorkshopRegistrationPage = lazy(() => import('./pages/WorkshopRegistrationPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const FavoritesPage = lazy(() => import('./pages/FavoritesPage'));
const WorkshopDetailsPage = lazy(() => import('./pages/WorkshopDetailsPage'));
const SubscriptionManagementPage = lazy(() => import('./pages/SubscriptionManagementPage'));
const AccountSettingsPage = lazy(() => import('./pages/AccountSettingsPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const WorkshopDashboardPage = lazy(() => import('./pages/WorkshopDashboardPage'));
const RentPage = lazy(() => import('./pages/RentPage'));
const RentalCarPage = lazy(() => import('./pages/RentalCarPage'));
const RentalOfficePage = lazy(() => import('./pages/RentalOfficePage'));
const RentExpatsPage = lazy(() => import('./pages/RentExpatsPage'));
const RentalRegisterPage = lazy(() => import('./pages/RentalRegisterPage'));
const RentalDashboardPage = lazy(() => import('./pages/RentalDashboardPage'));
const MyRentalsPage = lazy(() => import('./pages/MyRentalsPage'));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  // Every account needs a contact phone; Google and email sign-ups start without one.
  if (!user.phone) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/complete-profile?next=${next}`} replace />;
  }

  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  const location = useLocation();
  const hideHeaderFooter = location.pathname.startsWith('/admin') || location.pathname.startsWith('/workshop-admin');

  return (
    <ErrorBoundary>
      <div dir="rtl" className="bg-surface-white dark:bg-background font-body-md text-body-md text-on-surface dark:text-on-surface">
        <ScrollToTop />
        {!hideHeaderFooter && <Header />}

        <main className="min-h-screen">
          <Suspense fallback={<LoadingPage />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/browse" element={<BrowseCarsPage />} />
              <Route path="/car/:id" element={<CarDetailPage />} />
              <Route path="/workshops" element={<WorkshopsDirectoryPage />} />
              <Route path="/compare" element={<CarComparisonPage />} />
              <Route path="/post-ad" element={<ProtectedRoute><PostAdPage /></ProtectedRoute>} />
              <Route path="/edit-ad/:id" element={<ProtectedRoute><EditAdPage /></ProtectedRoute>} />
              <Route path="/dashboard" element={<ProtectedRoute><UserDashboard /></ProtectedRoute>} />
              <Route path="/dashboard/ads" element={<ProtectedRoute><AdsDashboardPage /></ProtectedRoute>} />
              <Route path="/dashboard/rentals" element={<ProtectedRoute><MyRentalsPage /></ProtectedRoute>} />
              <Route path="/wallet" element={<ProtectedRoute><WalletPage /></ProtectedRoute>} />
              <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
              <Route path="/favorites" element={<ProtectedRoute><FavoritesPage /></ProtectedRoute>} />
              <Route path="/workshop/:id" element={<WorkshopDetailsPage />} />
              <Route path="/workshop-registration" element={<ProtectedRoute><WorkshopRegistrationPage /></ProtectedRoute>} />
              <Route path="/subscription" element={<ProtectedRoute><SubscriptionManagementPage /></ProtectedRoute>} />
              <Route path="/account-settings" element={<ProtectedRoute><AccountSettingsPage /></ProtectedRoute>} />
              <Route path="/admin" element={<AdminRoute><AdminDashboardPage /></AdminRoute>} />
              <Route path="/workshop-admin" element={<ProtectedRoute><WorkshopDashboardPage /></ProtectedRoute>} />
              <Route path="/rent" element={<RentPage />} />
              <Route path="/rent/car/:id" element={<RentalCarPage />} />
              <Route path="/rent/office/:slug" element={<RentalOfficePage />} />
              <Route path="/rent/expats" element={<RentExpatsPage />} />
              <Route path="/rent/register" element={<ProtectedRoute><RentalRegisterPage /></ProtectedRoute>} />
              <Route path="/rent/dashboard" element={<ProtectedRoute><RentalDashboardPage /></ProtectedRoute>} />
              <Route path="/plans" element={<SubscriptionPlansPage />} />
              <Route path="/about" element={<AboutCARNAPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/complete-profile" element={<Login mode="profile" />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/advertise" element={<AdvertisePage />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/inspection" element={<InspectionPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>

        {!hideHeaderFooter && <Footer />}
        <InstallPrompt />
        <PushNotifier />
      </div>
    </ErrorBoundary>
  );
}

