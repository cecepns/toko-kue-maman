import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Search, Pencil, Trash2, Phone, MapPin } from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import {
  getErrorMessage,
  requestDelete,
  requestGet,
  requestPost,
  requestPut,
} from '../utils/request';
import { formatRupiah } from '../utils/format';
import { useDebounce } from '../hooks/useDebounce';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import SelectField from '../components/SelectField';
import { confirmToast } from '../components/confirmToast';

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: '1', label: 'Aktif' },
  { value: '0', label: 'Nonaktif' },
];

const FORM_STATUS_OPTIONS = [
  { value: 1, label: 'Aktif' },
  { value: 0, label: 'Nonaktif' },
];

const INITIAL_FORM = {
  name: '',
  phone: '',
  address: '',
  notes: '',
  is_active: 1,
};

export default function ConsignorsPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.CONSIGNORS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        is_active: statusFilter,
      });
      setRows(res.data || []);
      setPagination(res.pagination || { page: 1, limit, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat data penitip'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, statusFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, limit]);

  const openCreate = () => {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      name: item.name || '',
      phone: item.phone || '',
      address: item.address || '',
      notes: item.notes || '',
      is_active: item.is_active ?? 1,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Nama penitip wajib diisi');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await requestPut(API_ENDPOINTS.CONSIGNORS.UPDATE(editingId), form);
        toast.success('Data penitip diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.CONSIGNORS.CREATE, form);
        toast.success('Penitip baru ditambahkan');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menyimpan data penitip'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (item) => {
    confirmToast({
      title: 'Hapus Penitip',
      message: `Yakin ingin menghapus "${item.name}"?`,
      confirmText: 'Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.CONSIGNORS.DELETE(item.id));
          toast.success('Penitip berhasil dihapus');
          fetchData();
        } catch (err) {
          toast.error(getErrorMessage(err, 'Gagal menghapus penitip'));
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Data Penitip Kue</h2>
          <p className="text-sm text-stone-500">Daftar supplier/penitip kue basah dan kue kering</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Tambah Penitip
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama penitip, no HP, atau alamat..."
            className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
          />
        </div>
        <div className="w-full sm:w-48">
          <SelectField
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={setStatusFilter}
            isSearchable={false}
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5">
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : !rows.length ? (
          <EmptyState
            title="Belum ada data penitip"
            description="Tambahkan data penitip kue basah atau kue kering terlebih dahulu."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-3">Nama Penitip</th>
                    <th className="py-3 px-3">Kontak &amp; Alamat</th>
                    <th className="py-3 px-3 text-center">Jumlah Kue</th>
                    <th className="py-3 px-3 text-right">Belum Dibayar</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map((item) => (
                    <tr key={item.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-3">
                        <p className="font-semibold text-stone-900">{item.name}</p>
                        {item.notes && <p className="text-xs text-stone-500">{item.notes}</p>}
                      </td>
                      <td className="py-3 px-3 text-xs text-stone-600 space-y-0.5">
                        {item.phone && (
                          <div className="flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-stone-400" />
                            <span>{item.phone}</span>
                          </div>
                        )}
                        {item.address && (
                          <div className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-stone-400" />
                            <span>{item.address}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-medium">{item.total_products || 0}</td>
                      <td className="py-3 px-3 text-right font-semibold text-rose-600">
                        {formatRupiah(item.unpaid_payout)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                            item.is_active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-stone-100 text-stone-500'
                          }`}
                        >
                          {item.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded-lg text-stone-600 hover:bg-stone-100"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            title="Hapus"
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
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
              onLimitChange={setLimit}
            />
          </>
        )}
      </div>

      {/* Modal Create/Edit */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Data Penitip' : 'Tambah Penitip Baru'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Nama Penitip <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Contoh: Ibu Ani (Kue Basah)"
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">No. HP / WhatsApp</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="0812xxxxxxxx"
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Alamat</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Alamat penitip"
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Catatan</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Jadwal titip, catatan khusus, dll"
              className="w-full p-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
            />
          </div>
          <SelectField
            label="Status"
            options={FORM_STATUS_OPTIONS}
            value={form.is_active}
            onChange={(val) => setForm({ ...form, is_active: Number(val) })}
            isSearchable={false}
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
