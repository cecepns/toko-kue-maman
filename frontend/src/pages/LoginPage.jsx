import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CakeSlice, Eye, EyeOff, Lock, User } from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import { getErrorMessage, requestPost } from '../utils/request';

export default function LoginPage({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      toast.error('Username dan password wajib diisi');
      return;
    }
    setLoading(true);
    try {
      const res = await requestPost(API_ENDPOINTS.AUTH.LOGIN, {
        username: username.trim(),
        password,
      });
      const { token, user } = res.data;
      localStorage.setItem('tkm_token', token);
      localStorage.setItem('tkm_user', JSON.stringify(user));
      onLoginSuccess(user);
      toast.success(`Selamat datang, ${user.name}!`);
      navigate('/');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal login'));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (u, p) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-bakery-50 via-amber-50 to-stone-100 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-stone-200 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-bakery-600 text-white flex items-center justify-center shadow-md mb-3">
            <CakeSlice className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-stone-900">Toko Kue Maman</h1>
          <p className="text-sm text-stone-500 mt-1">
            Aplikasi Kasir, Penitipan Kue &amp; Laporan
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Username</label>
            <div className="relative">
              <User className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full h-10 pl-9 pr-10 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-2.5 p-0.5 text-stone-400 hover:text-stone-600 transition"
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-bakery-600 text-white font-semibold text-sm hover:bg-bakery-700 disabled:opacity-50 transition shadow-xs"
          >
            {loading ? 'Memproses...' : 'Masuk ke Aplikasi'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-stone-200">
          <p className="text-xs text-stone-500 text-center mb-2">Akun Demo Cepat:</p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('admin', 'admin123')}
              className="px-2 py-1.5 text-xs rounded-lg border border-stone-200 bg-stone-50 hover:bg-bakery-50 text-stone-700 font-medium"
            >
              Owner
            </button>
            <button
              type="button"
              onClick={() => fillDemo('kasir1', 'kasir123')}
              className="px-2 py-1.5 text-xs rounded-lg border border-stone-200 bg-stone-50 hover:bg-bakery-50 text-stone-700 font-medium"
            >
              Kasir Pagi
            </button>
            <button
              type="button"
              onClick={() => fillDemo('kasir2', 'kasir123')}
              className="px-2 py-1.5 text-xs rounded-lg border border-stone-200 bg-stone-50 hover:bg-bakery-50 text-stone-700 font-medium"
            >
              Kasir Sore
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
