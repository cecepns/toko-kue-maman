import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { API_ENDPOINTS } from './utils/endpoints';
import { requestGet } from './utils/request';
import SidebarLayout from './components/SidebarLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PosPage from './pages/PosPage';
import ConsignmentsPage from './pages/ConsignmentsPage';
import ConsignorsPage from './pages/ConsignorsPage';
import ProductsPage from './pages/ProductsPage';
import TransactionsPage from './pages/TransactionsPage';
import ReportsPage from './pages/ReportsPage';
import ShiftsPage from './pages/ShiftsPage';
import SettingsPage from './pages/SettingsPage';

function ProtectedRoute({ user, children }) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('tkm_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [settings, setSettings] = useState(null);

  const fetchSettings = useCallback(async () => {
    if (!localStorage.getItem('tkm_token')) return;
    try {
      const res = await requestGet(API_ENDPOINTS.SETTINGS.GET);
      setSettings(res.data);
    } catch {
      // ignore on initial load if offline
    }
  }, []);

  useEffect(() => {
    if (user) fetchSettings();
  }, [user, fetchSettings]);

  const handleLogout = () => {
    localStorage.removeItem('tkm_token');
    localStorage.removeItem('tkm_user');
    setUser(null);
  };

  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
      <Routes>
        <Route
          path="/login"
          element={
            user ? <Navigate to="/" replace /> : <LoginPage onLoginSuccess={setUser} />
          }
        />

        <Route
          element={
            <ProtectedRoute user={user}>
              <SidebarLayout user={user} onLogout={handleLogout} settings={settings} />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<DashboardPage />} />
          <Route path="/kasir" element={<PosPage user={user} settings={settings} />} />
          <Route path="/penitipan" element={<ConsignmentsPage settings={settings} />} />
          <Route path="/penitip" element={<ConsignorsPage />} />
          <Route path="/produk" element={<ProductsPage />} />
          <Route path="/transaksi" element={<TransactionsPage user={user} settings={settings} />} />
          <Route path="/laporan" element={<ReportsPage />} />
          <Route path="/shift" element={<ShiftsPage user={user} />} />
          <Route
            path="/pengaturan"
            element={<SettingsPage settings={settings} onSettingsUpdated={fetchSettings} />}
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
