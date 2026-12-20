import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Play, Square, Plus, Pencil, Trash2, Search } from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import {
  getErrorMessage,
  requestDelete,
  requestGet,
  requestPost,
  requestPut,
} from '../utils/request';
import { formatDateTime, formatRupiah } from '../utils/format';
import { useDebounce } from '../hooks/useDebounce';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import SelectField from '../components/SelectField';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import { confirmToast } from '../components/confirmToast';

const SHIFT_OPTIONS = [
  { value: 'Shift 1 (Pagi)', label: 'Shift 1 (Pagi)' },
  { value: 'Shift 2 (Sore)', label: 'Shift 2 (Sore)' },
];

const ROLE_OPTIONS = [
  { value: 'kasir', label: 'Kasir' },
  { value: 'admin', label: 'Owner / Admin' },
];

export default function ShiftsPage({ user }) {
  const [shifts, setShifts] = useState([]);
  const [shiftPag, setShiftPag] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [shiftPage, setShiftPage] = useState(1);
  const [shiftLimit, setShiftLimit] = useState(10);
  const [loadingShifts, setLoadingShifts] = useState(true);

  const [openModal, setOpenModal] = useState(false);
  const [openShiftName, setOpenShiftName] = useState(user?.shift_default || 'Shift 1 (Pagi)');
  const [openingCash, setOpeningCash] = useState('200000');

  const [closeModal, setCloseModal] = useState(false);
  const [closingShift, setClosingShift] = useState(null);
  const [closingCash, setClosingCash] = useState('');

  // Employees state
  const [users, setUsers] = useState([]);
  const [userPag, setUserPag] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [userPage, setUserPage] = useState(1);
  const [userLimit, setUserLimit] = useState(10);
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebounce(userSearch, 350);
  const [loadingUsers, setLoadingUsers] = useState(true);

  const [userModal, setUserModal] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [userForm, setUserForm] = useState({
    name: '',
    username: '',
    password: '',
    role: 'kasir',
    shift_default: 'Shift 1 (Pagi)',
    phone: '',
  });

  const fetchShifts = useCallback(async () => {
    setLoadingShifts(true);
    try {
      const res = await requestGet(API_ENDPOINTS.SHIFTS.LIST, {
        page: shiftPage,
        limit: shiftLimit,
      });
      setShifts(res.data || []);
      setShiftPag(res.pagination || { page: 1, limit: shiftLimit, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat riwayat shift'));
    } finally {
      setLoadingShifts(false);
    }
  }, [shiftPage, shiftLimit]);

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await requestGet(API_ENDPOINTS.USERS.LIST, {
        page: userPage,
        limit: userLimit,
        search: debouncedUserSearch,
      });
      setUsers(res.data || []);
      setUserPag(res.pagination || { page: 1, limit: userLimit, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat data karyawan'));
    } finally {
      setLoadingUsers(false);
    }
  }, [userPage, userLimit, debouncedUserSearch]);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    try {
      await requestPost(API_ENDPOINTS.SHIFTS.OPEN, {
        shift_name: openShiftName,
        opening_cash: Number(openingCash) || 0,
      });
      toast.success('Shift kasir berhasil dibuka');
      setOpenModal(false);
      fetchShifts();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal membuka shift'));
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    try {
      await requestPost(API_ENDPOINTS.SHIFTS.CLOSE(closingShift.id), {
        closing_cash: Number(closingCash) || 0,
      });
      toast.success('Shift berhasil ditutup');
      setCloseModal(false);
      fetchShifts();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menutup shift'));
    }
  };

  const handleUserSubmit = async (e) => {
    e.preventDefault();
    if (!userForm.name.trim() || !userForm.username.trim()) {
      toast.error('Nama dan username wajib diisi');
      return;
    }
    try {
      if (editingUserId) {
        await requestPut(API_ENDPOINTS.USERS.UPDATE(editingUserId), userForm);
        toast.success('Data karyawan diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.USERS.CREATE, userForm);
        toast.success('Karyawan baru ditambahkan');
      }
      setUserModal(false);
      fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menyimpan karyawan'));
    }
  };

  const handleDeleteUser = (u) => {
    confirmToast({
      title: 'Hapus Karyawan',
      message: `Yakin menghapus "${u.name}"?`,
      confirmText: 'Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.USERS.DELETE(u.id));
          toast.success('Karyawan dihapus');
          fetchUsers();
        } catch (err) {
          toast.error(getErrorMessage(err, 'Gagal menghapus karyawan'));
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Shift Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-stone-900">Shift Kasir</h2>
            <p className="text-sm text-stone-500">Catat buka/tutup shift pagi dan sore (2 shift karyawan)</p>
          </div>
          <button
            type="button"
            onClick={() => setOpenModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700"
          >
            <Play className="w-4 h-4" />
            Buka Shift Baru
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5">
          {loadingShifts ? (
            <TableSkeleton rows={4} cols={5} />
          ) : !shifts.length ? (
            <EmptyState title="Belum ada shift" description="Klik Buka Shift Baru saat mulai jaga kasir." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                    <tr>
                      <th className="py-2.5 px-3">Shift &amp; Kasir</th>
                      <th className="py-2.5 px-3">Waktu Buka / Tutup</th>
                      <th className="py-2.5 px-3 text-right">Kas Awal</th>
                      <th className="py-2.5 px-3 text-right">Total Penjualan</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {shifts.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-stone-900">{s.shift_name}</p>
                          <p className="text-xs text-stone-500">{s.cashier_name}</p>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-stone-600">
                          <p>Buka: {formatDateTime(s.opened_at)}</p>
                          {s.closed_at && <p>Tutup: {formatDateTime(s.closed_at)}</p>}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatRupiah(s.opening_cash)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                          {formatRupiah(s.total_sales)} ({s.total_tx} tx)
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                              s.status === 'open'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            {s.status === 'open' ? 'Aktif' : 'Ditutup'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {s.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => {
                                setClosingShift(s);
                                setClosingCash(String(Number(s.opening_cash) + Number(s.total_sales)));
                                setCloseModal(true);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-medium hover:bg-rose-100"
                            >
                              <Square className="w-3.5 h-3.5" />
                              Tutup Shift
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination pagination={shiftPag} onPageChange={setShiftPage} onLimitChange={setShiftLimit} />
            </>
          )}
        </div>
      </div>

      {/* Karyawan Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-stone-900">Daftar Karyawan Shift</h3>
            <p className="text-sm text-stone-500">Kelola akun kasir Shift 1 (Pagi) dan Shift 2 (Sore)</p>
          </div>
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                setEditingUserId(null);
                setUserForm({
                  name: '',
                  username: '',
                  password: '',
                  role: 'kasir',
                  shift_default: 'Shift 1 (Pagi)',
                  phone: '',
                });
                setUserModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-stone-300 bg-white text-sm font-medium text-stone-800 hover:bg-stone-50"
            >
              <Plus className="w-4 h-4" />
              Tambah Karyawan
            </button>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Cari nama atau username karyawan..."
              className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg"
            />
          </div>

          {loadingUsers ? (
            <TableSkeleton rows={3} cols={5} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                    <tr>
                      <th className="py-2.5 px-3">Nama</th>
                      <th className="py-2.5 px-3">Username</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Shift Default</th>
                      {user?.role === 'admin' && <th className="py-2.5 px-3 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 px-3 font-semibold text-stone-900">{u.name}</td>
                        <td className="py-2.5 px-3 text-stone-600">{u.username}</td>
                        <td className="py-2.5 px-3">
                          <span className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-stone-700">{u.shift_default}</td>
                        {user?.role === 'admin' && (
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUserId(u.id);
                                  setUserForm({
                                    name: u.name,
                                    username: u.username,
                                    password: '',
                                    role: u.role,
                                    shift_default: u.shift_default,
                                    phone: u.phone || '',
                                  });
                                  setUserModal(true);
                                }}
                                className="p-1.5 rounded-lg text-stone-600 hover:bg-stone-100"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination pagination={userPag} onPageChange={setUserPage} onLimitChange={setUserLimit} />
            </>
          )}
        </div>
      </div>

      {/* Modal Open Shift */}
      <Modal isOpen={openModal} onClose={() => setOpenModal(false)} title="Buka Shift Kasir">
        <form onSubmit={handleOpenShift} className="space-y-4">
          <SelectField
            label="Pilih Shift"
            options={SHIFT_OPTIONS}
            value={openShiftName}
            onChange={setOpenShiftName}
            isSearchable={false}
          />
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Modal Awal Laci (Rp)</label>
            <input
              type="number"
              min="0"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpenModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-sm">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-bakery-600 text-white text-sm font-medium">
              Buka Shift
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Close Shift */}
      <Modal isOpen={closeModal} onClose={() => setCloseModal(false)} title="Tutup Shift Kasir">
        <form onSubmit={handleCloseShift} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Total Uang Akhir Laci (Rp)</label>
            <input
              type="number"
              min="0"
              value={closingCash}
              onChange={(e) => setClosingCash(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCloseModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-sm">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-medium">
              Tutup Shift
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal User Create/Edit */}
      <Modal
        isOpen={userModal}
        onClose={() => setUserModal(false)}
        title={editingUserId ? 'Edit Karyawan' : 'Tambah Karyawan'}
      >
        <form onSubmit={handleUserSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Nama Lengkap *</label>
            <input
              type="text"
              value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Username *</label>
              <input
                type="text"
                value={userForm.username}
                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                Password {editingUserId ? '(opsional)' : '*'}
              </label>
              <input
                type="password"
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                placeholder="Min 6 karakter"
                className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Role"
              options={ROLE_OPTIONS}
              value={userForm.role}
              onChange={(val) => setUserForm({ ...userForm, role: val })}
              isSearchable={false}
            />
            <SelectField
              label="Shift Default"
              options={SHIFT_OPTIONS}
              value={userForm.shift_default}
              onChange={(val) => setUserForm({ ...userForm, shift_default: val })}
              isSearchable={false}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUserModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-sm">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-bakery-600 text-white text-sm font-medium">
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
