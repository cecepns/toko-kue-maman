import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Search, Receipt, Pencil, Trash2, Plus } from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import {
  getErrorMessage,
  requestDelete,
  requestGet,
  requestPut,
} from '../utils/request';
import { formatDateTime, formatRupiah, toYMD } from '../utils/format';
import { useDebounce } from '../hooks/useDebounce';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import SelectField from '../components/SelectField';
import AsyncApiSelect from '../components/AsyncApiSelect';
import DatePickerField from '../components/DatePickerField';
import Modal from '../components/Modal';
import ReceiptModal from '../components/ReceiptModal';
import { confirmToast } from '../components/confirmToast';

const PAYMENT_OPTIONS = [
  { value: '', label: 'Semua Metode' },
  { value: 'Tunai', label: 'Tunai' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'Transfer', label: 'Transfer' },
];

const FORM_PAYMENT_OPTIONS = PAYMENT_OPTIONS.filter((o) => o.value !== '');

const SHIFT_OPTIONS = [
  { value: '', label: 'Semua Shift' },
  { value: 'Shift 1 (Pagi)', label: 'Shift 1 (Pagi)' },
  { value: 'Shift 2 (Sore)', label: 'Shift 2 (Sore)' },
];

const FORM_SHIFT_OPTIONS = SHIFT_OPTIONS.filter((o) => o.value !== '');

export default function TransactionsPage({ user, settings }) {
  const isAdmin = user?.role === 'admin';

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [shiftName, setShiftName] = useState('');
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [selectedTx, setSelectedTx] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  // Edit Modal State (Admin)
  const [editOpen, setEditOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [editDate, setEditDate] = useState(new Date());
  const [editShift, setEditShift] = useState('Shift 1 (Pagi)');
  const [editPayment, setEditPayment] = useState('Tunai');
  const [editDiscount, setEditDiscount] = useState('0');
  const [editPaid, setEditPaid] = useState('0');
  const [editNotes, setEditNotes] = useState('');
  const [editItems, setEditItems] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.TRANSACTIONS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        payment_method: paymentMethod,
        shift_name: shiftName,
        start_date: toYMD(startDate),
        end_date: toYMD(endDate),
      });
      setRows(res.data || []);
      setPagination(res.pagination || { page: 1, limit, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat riwayat transaksi'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, paymentMethod, shiftName, startDate, endDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, paymentMethod, shiftName, startDate, endDate, limit]);

  const openReceipt = async (id) => {
    try {
      const res = await requestGet(API_ENDPOINTS.TRANSACTIONS.DETAIL(id));
      setSelectedTx(res.data);
      setReceiptOpen(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat detail struk'));
    }
  };

  const openEditModal = async (id) => {
    try {
      const res = await requestGet(API_ENDPOINTS.TRANSACTIONS.DETAIL(id));
      const tx = res.data;
      setEditingTx(tx);
      setEditDate(tx.transaction_date ? new Date(tx.transaction_date.replace(' ', 'T')) : new Date());
      setEditShift(tx.shift_name || 'Shift 1 (Pagi)');
      setEditPayment(tx.payment_method || 'Tunai');
      setEditDiscount(String(tx.discount ?? 0));
      setEditPaid(String(tx.paid_amount ?? tx.total_amount ?? 0));
      setEditNotes(tx.notes || '');
      setEditItems(
        (tx.items || []).map((it) => ({
          product: {
            value: it.product_id,
            label: it.product_name,
            sell_price: Number(it.sell_price),
          },
          qty: String(it.qty),
          sell_price: Number(it.sell_price),
        }))
      );
      setEditOpen(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat detail transaksi'));
    }
  };

  const editSubtotal = useMemo(
    () =>
      editItems.reduce(
        (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.sell_price) || 0),
        0
      ),
    [editItems]
  );
  const editTotal = Math.max(0, editSubtotal - (Number(editDiscount) || 0));
  const editChange =
    editPayment === 'Tunai' ? Math.max(0, (Number(editPaid) || 0) - editTotal) : 0;

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    const validItems = editItems.filter((it) => it.product?.value && Number(it.qty) > 0);
    if (!validItems.length) {
      toast.error('Minimal harus ada 1 item produk');
      return;
    }
    if (editPayment === 'Tunai' && Number(editPaid) < editTotal) {
      toast.error('Nominal bayar tunai kurang dari total tagihan');
      return;
    }

    setSavingEdit(true);
    try {
      const ymd = toYMD(editDate);
      const timePart = editingTx?.transaction_date?.split(' ')[1] || '12:00:00';
      await requestPut(API_ENDPOINTS.TRANSACTIONS.UPDATE(editingTx.id), {
        transaction_date: `${ymd} ${timePart}`,
        shift_name: editShift,
        payment_method: editPayment,
        discount: Number(editDiscount) || 0,
        paid_amount: editPayment === 'Tunai' ? Number(editPaid) || 0 : editTotal,
        notes: editNotes,
        items: validItems.map((it) => ({
          product_id: it.product.value,
          qty: Number(it.qty),
        })),
      });
      toast.success('Transaksi berhasil diperbarui');
      setEditOpen(false);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memperbarui transaksi'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteTx = (tx) => {
    confirmToast({
      title: 'Hapus Transaksi',
      message: `Yakin menghapus transaksi ${tx.invoice_number}? Stok produk dan rekap titipan akan otomatis dikembalikan.`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.TRANSACTIONS.DELETE(tx.id));
          toast.success('Transaksi berhasil dihapus dan stok dikembalikan');
          fetchData();
        } catch (err) {
          toast.error(getErrorMessage(err, 'Gagal menghapus transaksi'));
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-stone-900">Riwayat Transaksi</h2>
        <p className="text-sm text-stone-500">
          Daftar seluruh transaksi kasir, cetak ulang struk{isAdmin ? ', serta edit/hapus transaksi' : ''}
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no invoice / kasir..."
            className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30"
          />
        </div>
        <SelectField
          options={PAYMENT_OPTIONS}
          value={paymentMethod}
          onChange={setPaymentMethod}
          isSearchable={false}
        />
        <SelectField
          options={SHIFT_OPTIONS}
          value={shiftName}
          onChange={setShiftName}
          isSearchable={false}
        />
        <DatePickerField
          selected={startDate}
          onChange={setStartDate}
          placeholder="Dari tanggal"
          isClearable
        />
        <DatePickerField
          selected={endDate}
          onChange={setEndDate}
          placeholder="Sampai tanggal"
          isClearable
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : !rows.length ? (
          <EmptyState title="Belum ada transaksi" description="Transaksi yang selesai akan tercatat di sini." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-3">No. Invoice</th>
                    <th className="py-3 px-3">Tanggal &amp; Waktu</th>
                    <th className="py-3 px-3">Kasir / Shift</th>
                    <th className="py-3 px-3">Metode</th>
                    <th className="py-3 px-3 text-right">Total</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map((tx) => (
                    <tr key={tx.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-3 font-semibold text-stone-900">{tx.invoice_number}</td>
                      <td className="py-3 px-3 text-stone-600">{formatDateTime(tx.transaction_date)}</td>
                      <td className="py-3 px-3">
                        <p className="text-stone-800 font-medium">{tx.cashier_name}</p>
                        <p className="text-xs text-stone-500">{tx.shift_name}</p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">
                          {tx.payment_method}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-stone-900">
                        {formatRupiah(tx.total_amount)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openReceipt(tx.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bakery-50 text-bakery-700 text-xs font-medium hover:bg-bakery-100"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            Struk
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(tx.id)}
                                className="p-1.5 rounded-lg text-stone-600 hover:bg-stone-100"
                                title="Edit Transaksi"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTx(tx)}
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                title="Hapus Transaksi"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} onLimitChange={setLimit} />
          </>
        )}
      </div>

      <ReceiptModal
        isOpen={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        transaction={selectedTx}
        settings={settings}
      />

      {/* Modal Edit Transaksi (Admin Only) */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit Transaksi ${editingTx?.invoice_number || ''}`}
        subtitle="Stok produk akan otomatis disesuaikan ulang saat disimpan"
        size="xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <DatePickerField
              label="Tanggal Transaksi"
              selected={editDate}
              onChange={(d) => d && setEditDate(d)}
            />
            <SelectField
              label="Shift"
              options={FORM_SHIFT_OPTIONS}
              value={editShift}
              onChange={setEditShift}
              isSearchable={false}
            />
            <SelectField
              label="Metode Pembayaran"
              options={FORM_PAYMENT_OPTIONS}
              value={editPayment}
              onChange={setEditPayment}
              isSearchable={false}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-stone-800">Item Transaksi</label>
              <button
                type="button"
                onClick={() =>
                  setEditItems((prev) => [...prev, { product: null, qty: '1', sell_price: 0 }])
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-bakery-50 text-bakery-700 text-xs font-semibold hover:bg-bakery-100"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Item
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {editItems.map((row, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl border border-stone-200 bg-stone-50 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <div className="sm:col-span-6">
                    <AsyncApiSelect
                      endpoint={API_ENDPOINTS.PRODUCTS.LIST}
                      queryParams={{ is_active: 1 }}
                      mapOption={(p) => ({
                        value: p.id,
                        label: `${p.name} (${formatRupiah(p.sell_price)})`,
                        sell_price: Number(p.sell_price),
                      })}
                      value={row.product}
                      onChange={(opt) =>
                        setEditItems((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, product: opt, sell_price: opt?.sell_price || 0 }
                              : r
                          )
                        )
                      }
                      placeholder="Cari produk..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      min="1"
                      value={row.qty}
                      onChange={(e) =>
                        setEditItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r))
                        )
                      }
                      className="w-full h-10 px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                      placeholder="Qty"
                    />
                  </div>
                  <div className="sm:col-span-3 text-right text-sm font-semibold text-stone-800">
                    {formatRupiah((Number(row.qty) || 0) * (Number(row.sell_price) || 0))}
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {editItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Diskon (Rp)</label>
              <input
                type="number"
                min="0"
                value={editDiscount}
                onChange={(e) => setEditDiscount(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            {editPayment === 'Tunai' && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Nominal Bayar (Rp)</label>
                <input
                  type="number"
                  min="0"
                  value={editPaid}
                  onChange={(e) => setEditPaid(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
                />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Catatan</label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Catatan transaksi"
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          <div className="bg-stone-50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              Subtotal: <strong>{formatRupiah(editSubtotal)}</strong>
            </span>
            <span>
              Total: <strong className="text-bakery-700">{formatRupiah(editTotal)}</strong>
            </span>
            {editPayment === 'Tunai' && (
              <span>
                Kembalian: <strong className="text-emerald-700">{formatRupiah(editChange)}</strong>
              </span>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 text-sm font-medium text-stone-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-4 py-2 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 disabled:opacity-50"
            >
              {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
