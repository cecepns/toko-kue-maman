import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  ClipboardList,
  Receipt,
  BarChart3,
  Clock,
  Settings,
  LogOut,
  Menu,
  X,
  CakeSlice,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  User as UserIcon,
} from 'lucide-react';
import { confirmToast } from './confirmToast';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'kasir'] },
  { to: '/kasir', label: 'Kasir (POS)', icon: ShoppingCart, roles: ['admin', 'kasir'] },
  { to: '/penitipan', label: 'Penitipan Kue', icon: ClipboardList, roles: ['admin', 'kasir'] },
  { to: '/penitip', label: 'Data Penitip', icon: Users, roles: ['admin', 'kasir'] },
  { to: '/produk', label: 'Produk & Es Cup', icon: Package, roles: ['admin', 'kasir'] },
  { to: '/transaksi', label: 'Riwayat Transaksi', icon: Receipt, roles: ['admin', 'kasir'] },
  { to: '/laporan', label: 'Laporan & Excel', icon: BarChart3, roles: ['admin', 'kasir'] },
  { to: '/shift', label: 'Shift & Karyawan', icon: Clock, roles: ['admin', 'kasir'] },
  { to: '/pengaturan', label: 'Pengaturan Toko', icon: Settings, roles: ['admin'] },
];

export default function SidebarLayout({ user, onLogout, settings }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogoutClick = () => {
    setProfileOpen(false);
    confirmToast({
      title: 'Keluar Aplikasi',
      message: 'Apakah Anda yakin ingin keluar dari sesi kasir?',
      confirmText: 'Ya, Keluar',
      onConfirm: () => {
        onLogout();
        navigate('/login');
      },
    });
  };

  const filteredNav = NAV_ITEMS.filter((item) => item.roles.includes(user?.role || 'kasir'));

  return (
    <div className="min-h-screen flex bg-stone-100">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-stone-900/50 lg:hidden transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-white border-r border-stone-200 flex flex-col transition-all duration-300 ease-in-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-20' : 'w-64'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-stone-200 shrink-0">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-bakery-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <CakeSlice className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <h1 className="text-sm font-bold text-stone-900 truncate">
                  {settings?.store_name || 'Toko Kue Maman'}
                </h1>
                <p className="text-[11px] text-stone-500">Kasir &amp; Penitipan</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-stone-500 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
            title={collapsed ? 'Perluas menu' : 'Perkecil menu'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-bakery-50 text-bakery-700 border border-bakery-200'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-16 bg-white border-b border-stone-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-stone-600 hover:bg-stone-100"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="hidden sm:inline-block text-xs font-medium px-2.5 py-1 rounded-full bg-bakery-100 text-bakery-800">
              {user?.shift_default || 'Shift 1 (Pagi)'}
            </span>
          </div>

          {/* User Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((o) => !o)}
              className="inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 transition"
            >
              <div className="w-8 h-8 rounded-lg bg-bakery-600 text-white flex items-center justify-center shrink-0">
                <UserIcon className="w-4 h-4" />
              </div>
              <div className="text-left hidden sm:block max-w-[160px]">
                <p className="text-xs font-semibold text-stone-900 truncate">{user?.name}</p>
                <p className="text-[11px] text-stone-500 truncate">
                  {user?.role === 'admin' ? 'Owner / Admin' : 'Kasir'}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-stone-500 transition-transform ${
                  profileOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-stone-200 py-2 z-50">
                <div className="px-4 py-2 border-b border-stone-100">
                  <p className="text-sm font-semibold text-stone-900 truncate">{user?.name}</p>
                  <p className="text-xs text-stone-500 truncate">
                    {user?.role === 'admin' ? 'Owner / Admin' : 'Kasir'} • {user?.shift_default}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogoutClick}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 transition text-left"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar</span>
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
