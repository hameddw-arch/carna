
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import Header from './components/Header';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import BrowseCarsPage from './pages/BrowseCarsPage';
import CarDetailPage from './pages/CarDetailPage';
import WorkshopsDirectoryPage from './pages/WorkshopsDirectoryPage';
import SubscriptionPlansPage from './pages/SubscriptionPlansPage';
import AboutCARNAPage from './pages/AboutCARNAPageNew';
import Login from './pages/Login';
import Contact from './pages/Contact';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import NotFound from './pages/NotFound';
import InstallPrompt from './components/InstallPrompt';
import './App.css';

const LoadingPage = () => <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;

const CarComparisonPage = lazy(() => import('./pages/CarComparisonPage'));
const InspectionPage = lazy(() => import('./pages/InspectionPage'));
const PostAdPage = lazy(() => import('./pages/PostAdPage'));
const EditAdPage = lazy(() => import('./pages/EditAdPage'));
const UserDashboard = lazy(() => import('./pages/UserDashboard'));
const WalletPage = lazy(() => import('./pages/WalletPage'));
const WorkshopRegistrationPage = lazy(() => import('./pages/WorkshopRegistrationPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const FavoritesPage = lazy(() => import('./pages/FavoritesPage'));
const WorkshopDetailsPage = lazy(() => import('./pages/WorkshopDetailsPage'));
const SubscriptionManagementPage = lazy(() => import('./pages/SubscriptionManagementPage'));
const AccountSettingsPage = lazy(() => import('./pages/AccountSettingsPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const WorkshopDashboardPage = lazy(() => import('./pages/WorkshopDashboardPage'));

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
              <Route path="/wallet" element={<ProtectedRoute><WalletPage /></ProtectedRoute>} />
              <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
              <Route path="/favorites" element={<ProtectedRoute><FavoritesPage /></ProtectedRoute>} />
              <Route path="/workshop/:id" element={<WorkshopDetailsPage />} />
              <Route path="/workshop-registration" element={<ProtectedRoute><WorkshopRegistrationPage /></ProtectedRoute>} />
              <Route path="/subscription" element={<ProtectedRoute><SubscriptionManagementPage /></ProtectedRoute>} />
              <Route path="/account-settings" element={<ProtectedRoute><AccountSettingsPage /></ProtectedRoute>} />
              <Route path="/admin" element={<ProtectedRoute><AdminDashboardPage /></ProtectedRoute>} />
              <Route path="/workshop-admin" element={<ProtectedRoute><WorkshopDashboardPage /></ProtectedRoute>} />
              <Route path="/plans" element={<SubscriptionPlansPage />} />
              <Route path="/about" element={<AboutCARNAPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/complete-profile" element={<Login mode="profile" />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/inspection" element={<InspectionPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>

        {!hideHeaderFooter && <Footer />}
        <InstallPrompt />
      </div>
    </ErrorBoundary>
  );
}

