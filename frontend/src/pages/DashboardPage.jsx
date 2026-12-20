import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  TrendingUp,
  Wallet,
  ClipboardList,
  AlertCircle,
  ShoppingCart,
  PlusCircle,
} from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import { getErrorMessage, requestGet } from '../utils/request';
import { formatDateTime, formatRupiah } from '../utils/format';
import { CardSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await requestGet(API_ENDPOINTS.DASHBOARD.SUMMARY);
        setData(res.data);
      } catch (err) {
        toast.error(getErrorMessage(err, 'Gagal memuat dashboard'));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-stone-900">Dashboard Toko Kue Maman</h2>
        <CardSkeleton count={4} />
      </div>
    );
  }

  const cards = [
    {
      title: 'Omzet Hari Ini',
      value: formatRupiah(data?.today_revenue),
      sub: `${data?.today_tx || 0} transaksi selesai`,
      icon: TrendingUp,
      color: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: 'Laba Bersih Hari Ini',
      value: formatRupiah(data?.today_profit),
      sub: 'Selisih jual & modal/setor',
      icon: Wallet,
      color: 'bg-bakery-50 text-bakery-700',
    },
    {
      title: 'Penitipan Aktif',
      value: `${data?.active_consignments || 0} Batch`,
      sub: 'Belum tutup/settlement',
      icon: ClipboardList,
      color: 'bg-blue-50 text-blue-700',
    },
    {
      title: 'Hak Penitip Belum Dibayar',
      value: formatRupiah(data?.unpaid_payout),
      sub: 'Total tagihan ke penitip',
      icon: AlertCircle,
      color: 'bg-rose-50 text-rose-700',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Dashboard</h2>
          <p className="text-sm text-stone-500">Ringkasan penjualan, laba, dan penitipan kue hari ini</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/penitipan"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-stone-300 bg-white text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            <PlusCircle className="w-4 h-4" />
            Catat Titipan
          </Link>
          <Link
            to="/kasir"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 shadow-xs"
          >
            <ShoppingCart className="w-4 h-4" />
            Buka Kasir
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.title} className="bg-white rounded-2xl border border-stone-200 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-stone-500">{c.title}</span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${c.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-bold text-stone-900 mt-2">{c.value}</p>
              <p className="text-xs text-stone-500 mt-1">{c.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Two Columns: Recent Transactions & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-stone-900">Transaksi Terbaru</h3>
            <Link to="/transaksi" className="text-xs font-medium text-bakery-700 hover:underline">
              Lihat Semua
            </Link>
          </div>
          {!data?.recent_transactions?.length ? (
            <EmptyState title="Belum ada transaksi" description="Transaksi kasir akan muncul di sini." />
          ) : (
            <div className="divide-y divide-stone-100">
              {data.recent_transactions.map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">{tx.invoice_number}</p>
                    <p className="text-xs text-stone-500">
                      {formatDateTime(tx.transaction_date)} • {tx.cashier_name} ({tx.shift_name})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-stone-900">{formatRupiah(tx.total_amount)}</p>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                      {tx.payment_method}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-stone-900">Stok Menipis (&le; 5)</h3>
            <Link to="/produk" className="text-xs font-medium text-bakery-700 hover:underline">
              Kelola Produk
            </Link>
          </div>
          {!data?.low_stock?.length ? (
            <EmptyState title="Stok aman" description="Semua produk memiliki stok yang cukup." />
          ) : (
            <div className="divide-y divide-stone-100">
              {data.low_stock.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">{p.name}</p>
                    <p className="text-xs text-stone-500">
                      {p.category} • {p.product_type === 'titipan' ? `Titipan: ${p.consignor_name}` : 'Buatan Sendiri'}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      p.stock === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    Sisa {p.stock} {p.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
