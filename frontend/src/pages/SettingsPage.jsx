import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Bluetooth, Save } from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import { getErrorMessage, requestPut } from '../utils/request';
import SelectField from '../components/SelectField';
import {
  connectBluetoothPrinter,
  getPrinterStatus,
  printTestThermal,
} from '../utils/thermalPrinter';

const PAPER_OPTIONS = [
  { value: '58mm', label: '58mm (Thermal Mini / Bluetooth)' },
  { value: '80mm', label: '80mm (Thermal Lebar)' },
];

export default function SettingsPage({ settings, onSettingsUpdated }) {
  const [form, setForm] = useState({
    store_name: 'Toko Kue Maman',
    store_address: '',
    store_phone: '',
    receipt_footer: '',
    printer_paper_width: '58mm',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        store_name: settings.store_name || 'Toko Kue Maman',
        store_address: settings.store_address || '',
        store_phone: settings.store_phone || '',
        receipt_footer: settings.receipt_footer || '',
        printer_paper_width: settings.printer_paper_width || '58mm',
      });
    }
  }, [settings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await requestPut(API_ENDPOINTS.SETTINGS.UPDATE, form);
      toast.success('Pengaturan toko disimpan');
      if (onSettingsUpdated) onSettingsUpdated();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menyimpan pengaturan'));
    } finally {
      setSaving(false);
    }
  };

  const handleTestPrinter = async () => {
    try {
      if (!getPrinterStatus().connected) {
        await connectBluetoothPrinter();
      }
      await printTestThermal(form);
      toast.success('Test print berhasil dikirim ke printer Bluetooth!');
    } catch (err) {
      toast.error(err.message || 'Gagal test print Bluetooth');
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-xl font-bold text-stone-900">Pengaturan Toko &amp; Printer</h2>
        <p className="text-sm text-stone-500">Atur identitas struk dan ukuran kertas printer thermal Bluetooth</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">Nama Toko</label>
          <input
            type="text"
            value={form.store_name}
            onChange={(e) => setForm({ ...form, store_name: e.target.value })}
            className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">Alamat Toko</label>
          <textarea
            rows={2}
            value={form.store_address}
            onChange={(e) => setForm({ ...form, store_address: e.target.value })}
            className="w-full p-3 text-sm border border-stone-300 rounded-lg"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">No. Telepon</label>
            <input
              type="text"
              value={form.store_phone}
              onChange={(e) => setForm({ ...form, store_phone: e.target.value })}
              className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
            />
          </div>
          <SelectField
            label="Ukuran Kertas Thermal"
            options={PAPER_OPTIONS}
            value={form.printer_paper_width}
            onChange={(val) => setForm({ ...form, printer_paper_width: val })}
            isSearchable={false}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">Pesan Footer Struk</label>
          <input
            type="text"
            value={form.receipt_footer}
            onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
            className="w-full h-10 px-3 text-sm border border-stone-300 rounded-lg"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-200">
          <button
            type="button"
            onClick={handleTestPrinter}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-stone-300 bg-stone-50 text-sm font-medium text-stone-700 hover:bg-stone-100"
          >
            <Bluetooth className="w-4 h-4" />
            Test Print Thermal BT
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-bakery-600 text-white text-sm font-semibold hover:bg-bakery-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}
