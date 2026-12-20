import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Search, Pencil, Trash2, Image as ImageIcon } from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import { FILE_BASE_URL } from '../utils/api';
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
import AsyncApiSelect from '../components/AsyncApiSelect';
import { confirmToast } from '../components/confirmToast';

const CATEGORY_FILTER_OPTIONS = [
  { value: '', label: 'Semua Kategori' },
  { value: 'Kue Basah', label: 'Kue Basah' },
  { value: 'Kue Kering', label: 'Kue Kering' },
  { value: 'Minuman / Es Cup', label: 'Minuman / Es Cup' },
  { value: 'Lainnya', label: 'Lainnya' },
];

const CATEGORY_OPTIONS = CATEGORY_FILTER_OPTIONS.filter((o) => o.value !== '');

const TYPE_FILTER_OPTIONS = [
  { value: '', label: 'Semua Jenis' },
  { value: 'buatan_sendiri', label: 'Buatan Sendiri (Es Cup)' },
  { value: 'titipan', label: 'Titipan Kue' },
];

const TYPE_OPTIONS = TYPE_FILTER_OPTIONS.filter((o) => o.value !== '');

const UNIT_OPTIONS = [
  { value: 'pcs', label: 'pcs' },
  { value: 'cup', label: 'cup' },
  { value: 'pack', label: 'pack' },
  { value: 'box', label: 'box' },
];

const INITIAL_FORM = {
  code: '',
  name: '',
  category: 'Kue Basah',
  product_type: 'titipan',
  consignor: null,
  cost_price: '',
  sell_price: '',
  stock: '0',
  unit: 'pcs',
  image: null,
};

export default function ProductsPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.PRODUCTS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        category: categoryFilter,
        product_type: typeFilter,
      });
      setRows(res.data || []);
      setPagination(res.pagination || { page: 1, limit, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat produk'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, categoryFilter, typeFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, categoryFilter, typeFilter, limit]);

  const openCreate = () => {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      code: item.code || '',
      name: item.name || '',
      category: item.category || 'Kue Basah',
      product_type: item.product_type || 'titipan',
      consignor: item.consignor_id
        ? { value: item.consignor_id, label: item.consignor_name }
        : null,
      cost_price: String(item.cost_price ?? ''),
      sell_price: String(item.sell_price ?? ''),
      stock: String(item.stock ?? '0'),
      unit: item.unit || 'pcs',
      image: null,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.sell_price) {
      toast.error('Nama produk dan harga jual wajib diisi');
      return;
    }
    if (form.product_type === 'titipan' && !form.consignor?.value) {
      toast.error('Pilih penitip untuk produk titipan');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      if (form.code) fd.append('code', form.code.trim());
      fd.append('name', form.name.trim());
      fd.append('category', form.category);
      fd.append('product_type', form.product_type);
      if (form.product_type === 'titipan' && form.consignor?.value) {
        fd.append('consignor_id', form.consignor.value);
      }
      fd.append('cost_price', form.cost_price || 0);
      fd.append('sell_price', form.sell_price);
      fd.append('stock', form.stock || 0);
      fd.append('unit', form.unit);
      if (form.image) fd.append('image', form.image);

      if (editingId) {
        await requestPut(API_ENDPOINTS.PRODUCTS.UPDATE(editingId), fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success('Produk berhasil diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.PRODUCTS.CREATE, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success('Produk berhasil ditambahkan');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menyimpan produk'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (item) => {
    confirmToast({
      title: 'Hapus Produk',
      message: `Yakin ingin menghapus "${item.name}"?`,
      confirmText: 'Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.PRODUCTS.DELETE(item.id));
          toast.success('Produk berhasil dihapus');
          fetchData();
        } catch (err) {
          toast.error(getErrorMessage(err, 'Gagal menghapus produk'));
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Produk &amp; Es Cup</h2>
          <p className="text-sm text-stone-500">
            Kelola produk buatan sendiri (Es Cup) dan daftar kue titipan
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Tambah Produk
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama kue, kode, atau penitip..."
            className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
          />
        </div>
        <SelectField
          options={CATEGORY_FILTER_OPTIONS}
          value={categoryFilter}
          onChange={setCategoryFilter}
          isSearchable={false}
        />
        <SelectField
          options={TYPE_FILTER_OPTIONS}
          value={typeFilter}
          onChange={setTypeFilter}
          isSearchable={false}
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : !rows.length ? (
          <EmptyState title="Belum ada produk" description="Tambahkan Es Cup atau kue titipan terlebih dahulu." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-3">Produk</th>
                    <th className="py-3 px-3">Kategori / Jenis</th>
                    <th className="py-3 px-3">Penitip</th>
                    <th className="py-3 px-3 text-right">Modal / Setor</th>
                    <th className="py-3 px-3 text-right">Harga Jual</th>
                    <th className="py-3 px-3 text-center">Stok</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map((p) => (
                    <tr key={p.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          {p.image_url ? (
                            <img
                              src={`${FILE_BASE_URL}${p.image_url}`}
                              alt={p.name}
                              className="w-10 h-10 rounded-lg object-cover border border-stone-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-stone-100 text-stone-400 flex items-center justify-center shrink-0">
                              <ImageIcon className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-stone-900">{p.name}</p>
                            <p className="text-xs text-stone-500">{p.code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-xs font-medium text-stone-800">{p.category}</p>
                        <span
                          className={`inline-block mt-0.5 text-[11px] px-2 py-0.5 rounded-full ${
                            p.product_type === 'buatan_sendiri'
                              ? 'bg-sky-50 text-sky-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {p.product_type === 'buatan_sendiri' ? 'Buatan Sendiri' : 'Titipan'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-stone-600">
                        {p.consignor_name || '-'}
                      </td>
                      <td className="py-3 px-3 text-right text-stone-600">
                        {formatRupiah(p.cost_price)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-stone-900">
                        {formatRupiah(p.sell_price)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            p.stock <= 5 ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {p.stock} {p.unit}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg text-stone-600 hover:bg-stone-100"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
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

      {/* Modal Create / Edit */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Produk' : 'Tambah Produk Baru'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Kode Produk</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="Otomatis jika dikosongkan"
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                Nama Produk <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Es Cup Cokelat / Kue Lumpur"
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="Kategori"
              required
              options={CATEGORY_OPTIONS}
              value={form.category}
              onChange={(val) => setForm({ ...form, category: val })}
              isSearchable={false}
            />
            <SelectField
              label="Jenis Produk"
              required
              options={TYPE_OPTIONS}
              value={form.product_type}
              onChange={(val) =>
                setForm({
                  ...form,
                  product_type: val,
                  consignor: val === 'buatan_sendiri' ? null : form.consignor,
                })
              }
              isSearchable={false}
            />
          </div>

          {form.product_type === 'titipan' && (
            <AsyncApiSelect
              label="Pilih Penitip (Cari via API)"
              required
              endpoint={API_ENDPOINTS.CONSIGNORS.LIST}
              queryParams={{ is_active: 1 }}
              mapOption={(c) => ({ value: c.id, label: `${c.name}${c.phone ? ` (${c.phone})` : ''}` })}
              value={form.consignor}
              onChange={(opt) => setForm({ ...form, consignor: opt })}
              placeholder="Ketik nama penitip..."
            />
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                Harga Modal / Setor
              </label>
              <input
                type="number"
                min="0"
                value={form.cost_price}
                onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                placeholder="2000"
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                Harga Jual <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                value={form.sell_price}
                onChange={(e) => setForm({ ...form, sell_price: e.target.value })}
                placeholder="3000"
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Stok Awal</label>
              <input
                type="number"
                min="0"
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600"
              />
            </div>
            <SelectField
              label="Satuan"
              options={UNIT_OPTIONS}
              value={form.unit}
              onChange={(val) => setForm({ ...form, unit: val })}
              isSearchable={false}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Foto Produk (Opsional)</label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              onChange={(e) => setForm({ ...form, image: e.target.files?.[0] || null })}
              className="w-full text-sm text-stone-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-bakery-50 file:text-bakery-700 hover:file:bg-bakery-100"
            />
          </div>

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
              {submitting ? 'Menyimpan...' : 'Simpan Produk'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
