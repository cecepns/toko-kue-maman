import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  CreditCard,
  Image as ImageIcon,
} from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import { FILE_BASE_URL } from '../utils/api';
import { getErrorMessage, requestGet, requestPost } from '../utils/request';
import { formatRupiah } from '../utils/format';
import { useDebounce } from '../hooks/useDebounce';
import SelectField from '../components/SelectField';
import EmptyState from '../components/EmptyState';
import ReceiptModal from '../components/ReceiptModal';

const CATEGORY_OPTIONS = [
  { value: '', label: 'Semua Kategori' },
  { value: 'Minuman / Es Cup', label: 'Minuman / Es Cup' },
  { value: 'Kue Basah', label: 'Kue Basah' },
  { value: 'Kue Kering', label: 'Kue Kering' },
  { value: 'Lainnya', label: 'Lainnya' },
];

const PAYMENT_OPTIONS = [
  { value: 'Tunai', label: 'Tunai (Cash)' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'Transfer', label: 'Transfer Bank' },
];

const SHIFT_OPTIONS = [
  { value: 'Shift 1 (Pagi)', label: 'Shift 1 (Pagi)' },
  { value: 'Shift 2 (Sore)', label: 'Shift 2 (Sore)' },
];

export default function PosPage({ user, settings }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [category, setCategory] = useState('');

  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [shiftName, setShiftName] = useState(user?.shift_default || 'Shift 1 (Pagi)');
  const [activeShiftId, setActiveShiftId] = useState(null);
  const [paidAmount, setPaidAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [receiptTx, setReceiptTx] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.PRODUCTS.LIST, {
        page: 1,
        limit: 100,
        search: debouncedSearch,
        category,
        is_active: 1,
      });
      setProducts(res.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat daftar produk'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, category]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    (async () => {
      try {
        const res = await requestGet(API_ENDPOINTS.SHIFTS.ACTIVE);
        const active = (res.data || []).find((s) => s.shift_name === shiftName) || res.data?.[0];
        if (active) setActiveShiftId(active.id);
      } catch {
        // Ignore if no active shift
      }
    })();
  }, [shiftName]);

  const addToCart = (product) => {
    if (product.stock <= 0) {
      toast.error(`Stok "${product.name}" habis`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        if (existing.qty >= product.stock) {
          toast.error(`Maksimal stok tersedia: ${product.stock}`);
          return prev;
        }
        return prev.map((i) =>
          i.product_id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          sell_price: Number(product.sell_price),
          stock: product.stock,
          unit: product.unit,
          qty: 1,
        },
      ];
    });
  };

  const updateQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product_id !== productId) return item;
          const nextQty = item.qty + delta;
          if (nextQty > item.stock) {
            toast.error(`Stok maksimal ${item.stock}`);
            return item;
          }
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((i) => i.product_id !== productId));
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.sell_price, 0),
    [cart]
  );
  const numDiscount = Math.max(0, Number(discount) || 0);
  const totalAmount = Math.max(0, subtotal - numDiscount);
  const numPaid = paymentMethod === 'Tunai' ? Number(paidAmount) || 0 : totalAmount;
  const changeAmount = Math.max(0, numPaid - totalAmount);

  const handleCheckout = async () => {
    if (!cart.length) {
      toast.error('Keranjang masih kosong');
      return;
    }
    if (paymentMethod === 'Tunai' && numPaid < totalAmount) {
      toast.error('Nominal uang bayar kurang dari total tagihan');
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestPost(API_ENDPOINTS.TRANSACTIONS.CREATE, {
        items: cart.map((i) => ({ product_id: i.product_id, qty: i.qty })),
        payment_method: paymentMethod,
        discount: numDiscount,
        paid_amount: numPaid,
        shift_id: activeShiftId,
        shift_name: shiftName,
      });

      toast.success('Transaksi berhasil!');
      setReceiptTx(res.data);
      setReceiptOpen(true);
      setCart([]);
      setDiscount('0');
      setPaidAmount('');
      fetchProducts();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memproses transaksi'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Product Catalog */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kue atau Es Cup..."
              className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
            />
          </div>
          <div className="w-full sm:w-52">
            <SelectField
              options={CATEGORY_OPTIONS}
              value={category}
              onChange={setCategory}
              isSearchable={false}
            />
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 animate-pulse">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-36 bg-white rounded-2xl border border-stone-200 p-4" />
            ))}
          </div>
        ) : !products.length ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-6">
            <EmptyState title="Produk tidak ditemukan" description="Coba ubah kata kunci atau kategori." />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {products.map((p) => {
              const outOfStock = p.stock <= 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(p)}
                  className={`text-left bg-white rounded-2xl border p-3 transition flex flex-col justify-between ${
                    outOfStock
                      ? 'border-stone-200 opacity-50 cursor-not-allowed'
                      : 'border-stone-200 hover:border-bakery-400 hover:shadow-md active:scale-[0.98]'
                  }`}
                >
                  <div className="w-full">
                    <div className="w-full h-28 sm:h-32 rounded-xl bg-gradient-to-br from-amber-50/70 to-stone-100 overflow-hidden mb-2.5 flex items-center justify-center">
                      {p.image_url ? (
                        <img
                          src={`${FILE_BASE_URL}${p.image_url}`}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-stone-300" />
                      )}
                    </div>
                    <span
                      className={`inline-block max-w-full truncate text-[10px] font-semibold px-2 py-0.5 rounded-full mb-1 ${
                        p.product_type === 'buatan_sendiri'
                          ? 'bg-sky-50 text-sky-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {p.product_type === 'buatan_sendiri' ? 'Es Cup / Sendiri' : p.consignor_name || 'Titipan'}
                    </span>
                    <h4 className="text-sm font-semibold text-stone-900 line-clamp-2">{p.name}</h4>
                  </div>

                  <div className="mt-2 pt-2 border-t border-stone-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-bakery-700">
                      {formatRupiah(p.sell_price)}
                    </span>
                    <span className="text-[11px] text-stone-500">
                      Stok: {p.stock}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Cart & Payment */}
      <div className="lg:col-span-5 xl:col-span-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 sticky top-20 space-y-4">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-bakery-600" />
              <h3 className="text-base font-bold text-stone-900">Keranjang Kasir</h3>
            </div>
            <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-bakery-100 text-bakery-800">
              {cart.reduce((s, i) => s + i.qty, 0)} item
            </span>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
            {!cart.length ? (
              <p className="text-sm text-stone-400 text-center py-8">
                Klik produk di sebelah kiri untuk menambahkan ke keranjang
              </p>
            ) : (
              cart.map((item) => (
                <div key={item.product_id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-stone-900 truncate">{item.name}</p>
                    <p className="text-xs text-stone-500">{formatRupiah(item.sell_price)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(item.product_id, -1)}
                      className="w-7 h-7 rounded-lg border border-stone-300 flex items-center justify-center hover:bg-stone-100"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-sm font-semibold">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.product_id, 1)}
                      className="w-7 h-7 rounded-lg border border-stone-300 flex items-center justify-center hover:bg-stone-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product_id)}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 pt-3 border-t border-stone-200">
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                label="Shift"
                options={SHIFT_OPTIONS}
                value={shiftName}
                onChange={setShiftName}
                isSearchable={false}
              />
              <SelectField
                label="Metode Bayar"
                options={PAYMENT_OPTIONS}
                value={paymentMethod}
                onChange={setPaymentMethod}
                isSearchable={false}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Diskon (Rp)</label>
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30"
                />
              </div>
              {paymentMethod === 'Tunai' && (
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Uang Bayar (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder={String(totalAmount)}
                    className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30"
                  />
                </div>
              )}
            </div>

            {paymentMethod === 'Tunai' && totalAmount > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {[totalAmount, 10000, 20000, 50000, 100000].map((amt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPaidAmount(String(amt))}
                    className="px-2.5 py-1 text-xs font-medium rounded-lg border border-stone-200 bg-stone-50 hover:bg-bakery-50 text-stone-700"
                  >
                    {idx === 0 ? 'Uang Pas' : formatRupiah(amt)}
                  </button>
                ))}
              </div>
            )}

            <div className="bg-stone-50 rounded-xl p-3 space-y-1 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex justify-between font-bold text-base text-stone-900">
                <span>Total Tagihan</span>
                <span className="text-bakery-700">{formatRupiah(totalAmount)}</span>
              </div>
              {paymentMethod === 'Tunai' && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Kembalian</span>
                  <span>{formatRupiah(changeAmount)}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!cart.length || submitting}
              onClick={handleCheckout}
              className="w-full h-12 rounded-xl bg-bakery-600 text-white font-semibold text-sm hover:bg-bakery-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 shadow-sm transition"
            >
              <CreditCard className="w-4 h-4" />
              {submitting ? 'Memproses...' : 'Bayar & Cetak Struk'}
            </button>
          </div>
        </div>
      </div>

      <ReceiptModal
        isOpen={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        transaction={receiptTx}
        settings={settings}
      />
    </div>
  );
}
