import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Eye,
  Trash2,
  CheckCircle2,
  Bluetooth,
  Calculator,
} from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import {
  getErrorMessage,
  requestDelete,
  requestGet,
  requestPost,
} from '../utils/request';
import { formatDate, formatRupiah, toYMD } from '../utils/format';
import { useDebounce } from '../hooks/useDebounce';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import SelectField from '../components/SelectField';
import AsyncApiSelect from '../components/AsyncApiSelect';
import DatePickerField from '../components/DatePickerField';
import { confirmToast } from '../components/confirmToast';
import {
  connectBluetoothPrinter,
  getPrinterStatus,
  printConsignmentThermal,
} from '../utils/thermalPrinter';

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'active', label: 'Aktif (Berjalan)' },
  { value: 'settled', label: 'Selesai (Settled)' },
];

const PAYMENT_OPTIONS = [
  { value: '', label: 'Semua Pembayaran' },
  { value: 'unpaid', label: 'Belum Dibayar' },
  { value: 'paid', label: 'Sudah Lunas' },
];

const SHIFT_OPTIONS = [
  { value: 'Shift 1 (Pagi)', label: 'Shift 1 (Pagi)' },
  { value: 'Shift 2 (Sore)', label: 'Shift 2 (Sore)' },
];

export default function ConsignmentsPage({ settings }) {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [consignorFilter, setConsignorFilter] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Create Modal State (1 penitip bisa titip banyak macam kue)
  const [createOpen, setCreateOpen] = useState(false);
  const [formConsignor, setFormConsignor] = useState(null);
  const [formDate, setFormDate] = useState(new Date());
  const [formShift, setFormShift] = useState('Shift 1 (Pagi)');
  const [formNotes, setFormNotes] = useState('');
  const [formItems, setFormItems] = useState([
    { product: null, qty_in: '20', cost_price: '', sell_price: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Detail & Settlement Modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [returnMap, setReturnMap] = useState({});
  const [settling, setSettling] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.CONSIGNMENTS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        consignor_id: consignorFilter?.value,
        status: statusFilter,
        payment_status: paymentFilter,
        start_date: toYMD(startDate),
        end_date: toYMD(endDate),
      });
      setRows(res.data || []);
      setPagination(res.pagination || { page: 1, limit, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat data penitipan'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, consignorFilter, statusFilter, paymentFilter, startDate, endDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, consignorFilter, statusFilter, paymentFilter, startDate, endDate, limit]);

  const addItemRow = () => {
    setFormItems((prev) => [
      ...prev,
      { product: null, qty_in: '10', cost_price: '', sell_price: '' },
    ]);
  };

  const removeItemRow = (idx) => {
    setFormItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateItemRow = (idx, patch) => {
    setFormItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formConsignor?.value) {
      toast.error('Pilih penitip terlebih dahulu');
      return;
    }
    const validItems = formItems.filter((i) => i.product?.value && Number(i.qty_in) > 0);
    if (!validItems.length) {
      toast.error('Tambahkan minimal 1 macam kue yang dititipkan');
      return;
    }

    setSubmitting(true);
    try {
      await requestPost(API_ENDPOINTS.CONSIGNMENTS.CREATE, {
        consignor_id: formConsignor.value,
        consignment_date: toYMD(formDate),
        shift_name: formShift,
        notes: formNotes,
        items: validItems.map((i) => ({
          product_id: i.product.value,
          qty_in: Number(i.qty_in),
          cost_price: Number(i.cost_price),
          sell_price: Number(i.sell_price),
        })),
      });
      toast.success('Setoran penitipan kue berhasil dicatat');
      setCreateOpen(false);
      setFormConsignor(null);
      setFormNotes('');
      setFormItems([{ product: null, qty_in: '20', cost_price: '', sell_price: '' }]);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal mencatat penitipan'));
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await requestGet(API_ENDPOINTS.CONSIGNMENTS.DETAIL(id));
      const d = res.data;
      setDetailData(d);
      const initialReturns = {};
      (d.items || []).forEach((it) => {
        // Default sisa/retur = jika masih active, estimasi sisa = qty_in - qty_sold
        initialReturns[it.id] =
          d.status === 'settled' ? it.qty_returned : Math.max(0, it.qty_in - it.qty_sold);
      });
      setReturnMap(initialReturns);
      setDetailOpen(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat detail penitipan'));
    }
  };

  const handleSettle = async () => {
    if (!detailData) return;
    setSettling(true);
    try {
      await requestPost(API_ENDPOINTS.CONSIGNMENTS.SETTLE(detailData.id), {
        items: (detailData.items || []).map((it) => ({
          id: it.id,
          qty_returned: Number(returnMap[it.id] || 0),
        })),
      });
      toast.success('Rekap sisa/retur dan hak penitip berhasil disimpan');
      await openDetail(detailData.id);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menyimpan rekap'));
    } finally {
      setSettling(false);
    }
  };

  const handleMarkPaid = (id) => {
    confirmToast({
      title: 'Tandai Lunas ke Penitip',
      message: 'Konfirmasi bahwa hak penjualan kue sudah dibayarkan ke penitip?',
      confirmText: 'Ya, Tandai Lunas',
      onConfirm: async () => {
        try {
          await requestPost(API_ENDPOINTS.CONSIGNMENTS.PAY(id));
          toast.success('Pembayaran ke penitip ditandai LUNAS');
          await openDetail(id);
          fetchData();
        } catch (err) {
          toast.error(getErrorMessage(err, 'Gagal update pembayaran'));
        }
      },
    });
  };

  const handlePrintThermal = async () => {
    if (!detailData) return;
    try {
      if (!getPrinterStatus().connected) {
        await connectBluetoothPrinter();
      }
      await printConsignmentThermal(detailData, settings);
      toast.success('Nota penitipan dicetak ke Printer Bluetooth!');
    } catch (err) {
      toast.error(err.message || 'Gagal cetak nota ke printer Bluetooth');
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Catatan Penitipan',
      message: `Hapus catatan ${row.consignment_code}?`,
      confirmText: 'Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.CONSIGNMENTS.DELETE(row.id));
          toast.success('Data penitipan dihapus');
          fetchData();
        } catch (err) {
          toast.error(getErrorMessage(err, 'Gagal menghapus data'));
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Penitipan Kue</h2>
          <p className="text-sm text-stone-500">
            Catat setoran kue basah &amp; kering (multi-kue per penitip), hitung retur, dan bayar penitip
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Catat Titipan Baru
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode titip / penitip..."
            className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30"
          />
        </div>
        <AsyncApiSelect
          endpoint={API_ENDPOINTS.CONSIGNORS.LIST}
          mapOption={(c) => ({ value: c.id, label: c.name })}
          value={consignorFilter}
          onChange={setConsignorFilter}
          placeholder="Semua Penitip..."
        />
        <SelectField
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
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
          <TableSkeleton rows={5} cols={6} />
        ) : !rows.length ? (
          <EmptyState
            title="Belum ada catatan penitipan"
            description="Klik 'Catat Titipan Baru' untuk mencatat kue titipan hari ini."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-3">Kode &amp; Tanggal</th>
                    <th className="py-3 px-3">Penitip</th>
                    <th className="py-3 px-3 text-center">Macam / Qty</th>
                    <th className="py-3 px-3 text-center">Laku / Retur</th>
                    <th className="py-3 px-3 text-right">Hak Penitip</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-3">
                        <p className="font-semibold text-stone-900">{r.consignment_code}</p>
                        <p className="text-xs text-stone-500">
                          {formatDate(r.consignment_date)} • {r.shift_name}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-medium text-stone-800">{r.consignor_name}</td>
                      <td className="py-3 px-3 text-center">
                        <span className="font-semibold">{r.item_count}</span> macam ({r.total_titip_qty} pcs)
                      </td>
                      <td className="py-3 px-3 text-center text-xs">
                        <span className="text-emerald-700 font-semibold">{r.total_sold_qty} laku</span>
                        {' / '}
                        <span className="text-stone-500">{r.total_returned_qty} retur</span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-stone-900">
                        {formatRupiah(r.total_payout)}
                      </td>
                      <td className="py-3 px-3 text-center space-y-1">
                        <span
                          className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            r.status === 'settled'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {r.status === 'settled' ? 'Selesai' : 'Aktif'}
                        </span>
                        <br />
                        <span
                          className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            r.payment_status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {r.payment_status === 'paid' ? 'Lunas' : 'Belum Bayar'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetail(r.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-bakery-50 text-bakery-700 text-xs font-medium hover:bg-bakery-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Rekap
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(r)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Modal Create Batch Titipan */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Catat Setoran Penitipan Kue"
        subtitle="Satu penitip dapat menitipkan beberapa macam kue sekaligus"
        size="xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <AsyncApiSelect
              label="Pilih Penitip"
              required
              endpoint={API_ENDPOINTS.CONSIGNORS.LIST}
              queryParams={{ is_active: 1 }}
              mapOption={(c) => ({ value: c.id, label: c.name })}
              value={formConsignor}
              onChange={(opt) => setFormConsignor(opt)}
              placeholder="Cari nama penitip..."
            />
            <DatePickerField
              label="Tanggal Titip"
              required
              selected={formDate}
              onChange={(d) => setFormDate(d || new Date())}
            />
            <SelectField
              label="Shift Penerima"
              options={SHIFT_OPTIONS}
              value={formShift}
              onChange={setFormShift}
              isSearchable={false}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-stone-800">
                Daftar Kue yang Dititipkan ({formItems.length} macam)
              </label>
              <button
                type="button"
                onClick={addItemRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-bakery-50 text-bakery-700 text-xs font-semibold hover:bg-bakery-100"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Macam Kue
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {formItems.map((row, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-stone-200 bg-stone-50 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="sm:col-span-5">
                    <AsyncApiSelect
                      key={`cake-${idx}-${formConsignor?.value || 'all'}`}
                      label={idx === 0 ? 'Pilih Kue' : undefined}
                      endpoint={API_ENDPOINTS.PRODUCTS.LIST}
                      queryParams={{
                        product_type: 'titipan',
                        consignor_id: formConsignor?.value,
                      }}
                      mapOption={(p) => ({
                        value: p.id,
                        label: `${p.name} (${p.unit})`,
                        raw: p,
                      })}
                      value={row.product}
                      onChange={(opt) =>
                        updateItemRow(idx, {
                          product: opt,
                          cost_price: opt?.raw ? String(opt.raw.cost_price) : '',
                          sell_price: opt?.raw ? String(opt.raw.sell_price) : '',
                        })
                      }
                      placeholder="Cari nama kue..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-stone-600 mb-1">Qty Titip</label>
                    <input
                      type="number"
                      min="1"
                      value={row.qty_in}
                      onChange={(e) => updateItemRow(idx, { qty_in: e.target.value })}
                      className="w-full h-10 px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-stone-600 mb-1">Harga Setor</label>
                    <input
                      type="number"
                      min="0"
                      value={row.cost_price}
                      onChange={(e) => updateItemRow(idx, { cost_price: e.target.value })}
                      className="w-full h-10 px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-stone-600 mb-1">Harga Jual</label>
                    <input
                      type="number"
                      min="0"
                      value={row.sell_price}
                      onChange={(e) => updateItemRow(idx, { sell_price: e.target.value })}
                      className="w-full h-10 px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {formItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="p-2 rounded-lg text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Catatan</label>
            <input
              type="text"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Catatan tambahan (opsional)"
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 text-sm font-medium text-stone-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Setoran'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail & Settlement */}
      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={`Detail Penitipan ${detailData?.consignment_code || ''}`}
        subtitle={`${detailData?.consignor_name || ''} • ${formatDate(detailData?.consignment_date)}`}
        size="xl"
      >
        {detailData && (
          <div className="space-y-4">
            <div className="overflow-x-auto border border-stone-200 rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                  <tr>
                    <th className="py-2.5 px-3">Nama Kue</th>
                    <th className="py-2.5 px-3 text-center">Titip</th>
                    <th className="py-2.5 px-3 text-center">Sisa / Retur</th>
                    <th className="py-2.5 px-3 text-center">Terjual</th>
                    <th className="py-2.5 px-3 text-right">Harga Setor</th>
                    <th className="py-2.5 px-3 text-right">Hak Penitip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(detailData.items || []).map((it) => {
                    const ret = Number(returnMap[it.id] ?? it.qty_returned);
                    const sold = Math.max(0, it.qty_in - ret);
                    const estPayout = sold * Number(it.cost_price);
                    return (
                      <tr key={it.id}>
                        <td className="py-2.5 px-3 font-medium text-stone-900">{it.product_name}</td>
                        <td className="py-2.5 px-3 text-center">{it.qty_in}</td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="number"
                            min="0"
                            max={it.qty_in}
                            value={returnMap[it.id] ?? 0}
                            onChange={(e) =>
                              setReturnMap((prev) => ({
                                ...prev,
                                [it.id]: Math.max(0, Math.min(it.qty_in, Number(e.target.value) || 0)),
                              }))
                            }
                            className="w-20 h-8 px-2 text-center border border-stone-300 rounded-lg text-sm"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-emerald-700">
                          {sold}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatRupiah(it.cost_price)}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{formatRupiah(estPayout)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="bg-stone-50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-stone-500">Total Hak Penitip (Tersimpan)</p>
                <p className="text-xl font-bold text-stone-900">
                  {formatRupiah(detailData.total_payout)}
                </p>
                <p className="text-xs text-emerald-700 mt-0.5">
                  Keuntungan Toko: {formatRupiah(detailData.total_store_profit)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSettle}
                  disabled={settling}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  <Calculator className="w-4 h-4" />
                  {settling ? 'Menghitung...' : 'Simpan Rekap Retur'}
                </button>
                {detailData.payment_status !== 'paid' && (
                  <button
                    type="button"
                    onClick={() => handleMarkPaid(detailData.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Tandai Lunas
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePrintThermal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bakery-600 text-white text-xs font-semibold hover:bg-bakery-700"
                >
                  <Bluetooth className="w-4 h-4" />
                  Cetak Nota BT
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
