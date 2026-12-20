import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, TrendingUp, Wallet, ShoppingBag, Coffee } from 'lucide-react';
import { API_ENDPOINTS } from '../utils/endpoints';
import { getErrorMessage, requestGet } from '../utils/request';
import { formatRupiah, toYMD } from '../utils/format';
import { exportReportToExcel } from '../utils/excelExport';
import SelectField from '../components/SelectField';
import DatePickerField from '../components/DatePickerField';
import { CardSkeleton, TableSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';

const PERIOD_OPTIONS = [
  { value: 'daily', label: 'Rekap Harian' },
  { value: 'monthly', label: 'Rekap Bulanan' },
];

const SHIFT_OPTIONS = [
  { value: '', label: 'Semua Shift' },
  { value: 'Shift 1 (Pagi)', label: 'Shift 1 (Pagi)' },
  { value: 'Shift 2 (Sore)', label: 'Shift 2 (Sore)' },
];

const PAYMENT_OPTIONS = [
  { value: '', label: 'Semua Metode' },
  { value: 'Tunai', label: 'Tunai' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'Transfer', label: 'Transfer' },
];

export default function ReportsPage() {
  const now = new Date();
  const [startDate, setStartDate] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [endDate, setEndDate] = useState(now);
  const [periodType, setPeriodType] = useState('daily');
  const [shiftName, setShiftName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.REPORTS.SUMMARY, {
        start_date: toYMD(startDate),
        end_date: toYMD(endDate),
        period_type: periodType,
        shift_name: shiftName,
        payment_method: paymentMethod,
      });
      setReport(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat laporan'));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, periodType, shiftName, paymentMethod]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const exportRes = await requestGet(API_ENDPOINTS.REPORTS.EXPORT, {
        start_date: toYMD(startDate),
        end_date: toYMD(endDate),
        shift_name: shiftName,
        payment_method: paymentMethod,
      });
      exportReportToExcel({
        summaryData: report,
        exportData: exportRes.data,
      });
      toast.success('Laporan Excel lengkap berhasil diunduh!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal export Excel'));
    } finally {
      setExporting(false);
    }
  };

  const overview = report?.overview || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Laporan Harian &amp; Bulanan</h2>
          <p className="text-sm text-stone-500">
            Filter berdasarkan rentang tanggal dan export ke Excel dengan data lengkap
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportExcel}
          disabled={exporting || loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 shadow-xs"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Menyiapkan Excel...' : 'Export Excel Lengkap'}
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <DatePickerField
          label="Tanggal Mulai"
          selected={startDate}
          onChange={(d) => d && setStartDate(d)}
          maxDate={endDate}
        />
        <DatePickerField
          label="Tanggal Selesai"
          selected={endDate}
          onChange={(d) => d && setEndDate(d)}
          minDate={startDate}
        />
        <SelectField
          label="Tipe Rekap"
          options={PERIOD_OPTIONS}
          value={periodType}
          onChange={setPeriodType}
          isSearchable={false}
        />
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

      {loading ? (
        <CardSkeleton count={4} />
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
                <span>Total Omzet</span>
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-stone-900 mt-2">
                {formatRupiah(overview.total_revenue)}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {overview.total_transactions || 0} transaksi
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
                <span>Laba Bersih Toko</span>
                <Wallet className="w-4 h-4 text-bakery-600" />
              </div>
              <p className="text-2xl font-bold text-bakery-700 mt-2">
                {formatRupiah(overview.total_profit)}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Modal / Hak Penitip: {formatRupiah(overview.total_cost)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
                <span>Omzet Es Cup (Sendiri)</span>
                <Coffee className="w-4 h-4 text-sky-600" />
              </div>
              <p className="text-2xl font-bold text-stone-900 mt-2">
                {formatRupiah(overview.own_product_revenue)}
              </p>
              <p className="text-xs text-stone-500 mt-1">Produk buatan sendiri</p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
                <span>Omzet Kue Titipan</span>
                <ShoppingBag className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-stone-900 mt-2">
                {formatRupiah(overview.consignment_revenue)}
              </p>
              <p className="text-xs text-stone-500 mt-1">Kue basah &amp; kering</p>
            </div>
          </div>

          {/* Period Breakdown */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <h3 className="text-base font-semibold text-stone-900 mb-3">
              {periodType === 'monthly' ? 'Rekap Bulanan' : 'Rekap Harian'}
            </h3>
            {!report?.period_breakdown?.length ? (
              <EmptyState title="Belum ada data" description="Tidak ada transaksi pada rentang tanggal ini." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                    <tr>
                      <th className="py-2.5 px-3">Periode</th>
                      <th className="py-2.5 px-3 text-center">Transaksi</th>
                      <th className="py-2.5 px-3 text-center">Item Terjual</th>
                      <th className="py-2.5 px-3 text-right">Omzet</th>
                      <th className="py-2.5 px-3 text-right">Modal / Setor</th>
                      <th className="py-2.5 px-3 text-right">Laba Toko</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {report.period_breakdown.map((row) => (
                      <tr key={row.period}>
                        <td className="py-2.5 px-3 font-semibold text-stone-900">{row.period}</td>
                        <td className="py-2.5 px-3 text-center">{row.tx_count}</td>
                        <td className="py-2.5 px-3 text-center">{row.items_sold}</td>
                        <td className="py-2.5 px-3 text-right font-medium">{formatRupiah(row.revenue)}</td>
                        <td className="py-2.5 px-3 text-right text-stone-600">{formatRupiah(row.cost)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                          {formatRupiah(row.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Consignor Recap */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <h3 className="text-base font-semibold text-stone-900 mb-3">Rekap Per Penitip</h3>
            {loading ? (
              <TableSkeleton rows={3} cols={5} />
            ) : !report?.consignor_recap?.length ? (
              <EmptyState title="Belum ada rekap penitip" description="Tidak ada penitipan pada rentang tanggal ini." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-stone-500 bg-stone-50 border-b border-stone-200">
                    <tr>
                      <th className="py-2.5 px-3">Penitip</th>
                      <th className="py-2.5 px-3 text-center">Setoran</th>
                      <th className="py-2.5 px-3 text-center">Titip / Laku / Retur</th>
                      <th className="py-2.5 px-3 text-right">Total Hak Penitip</th>
                      <th className="py-2.5 px-3 text-right">Belum Dibayar</th>
                      <th className="py-2.5 px-3 text-right">Laba Toko</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {report.consignor_recap.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-3 font-semibold text-stone-900">{c.consignor_name}</td>
                        <td className="py-2.5 px-3 text-center">{c.batch_count}</td>
                        <td className="py-2.5 px-3 text-center text-xs">
                          {c.total_titip} / <span className="text-emerald-700 font-semibold">{c.total_sold}</span> / {c.total_returned}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatRupiah(c.total_payout)}</td>
                        <td className="py-2.5 px-3 text-right text-rose-600 font-semibold">
                          {formatRupiah(c.unpaid_payout)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                          {formatRupiah(c.total_store_profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
