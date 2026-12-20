import * as XLSX from 'xlsx';
import { formatDate, formatDateTime } from './format';

export function exportReportToExcel({ summaryData, exportData, filename }) {
  const wb = XLSX.utils.book_new();
  const overview = summaryData?.overview || {};
  const filters = summaryData?.filters || {};

  // Sheet 1: Ringkasan Laporan
  const summaryRows = [
    ['LAPORAN PENJUALAN & PENITIPAN - TOKO KUE MAMAN'],
    ['Periode', `${filters.start_date || '-'} s/d ${filters.end_date || '-'}`],
    ['Tipe Rekap', filters.period_type === 'monthly' ? 'Bulanan' : 'Harian'],
    [],
    ['RINGKASAN KEUANGAN', 'NILAI'],
    ['Total Transaksi', Number(overview.total_transactions || 0)],
    ['Total Omzet Penjualan', Number(overview.total_revenue || 0)],
    ['Total Diskon', Number(overview.total_discount || 0)],
    ['Total Modal / Hak Penitip', Number(overview.total_cost || 0)],
    ['Total Laba Bersih Toko', Number(overview.total_profit || 0)],
    ['Omzet Produk Sendiri (Es Cup)', Number(overview.own_product_revenue || 0)],
    ['Omzet Kue Titipan', Number(overview.consignment_revenue || 0)],
    [],
    ['REKAP PER PERIODE', 'Jml Transaksi', 'Item Terjual', 'Omzet', 'Modal/Hak Penitip', 'Laba Toko'],
    ...(summaryData?.period_breakdown || []).map((row) => [
      row.period,
      Number(row.tx_count),
      Number(row.items_sold),
      Number(row.revenue),
      Number(row.cost),
      Number(row.profit),
    ]),
    [],
    ['METODE PEMBAYARAN', 'Jml Transaksi', 'Total'],
    ...(summaryData?.payment_breakdown || []).map((row) => [
      row.payment_method,
      Number(row.tx_count),
      Number(row.total),
    ]),
    [],
    ['REKAP PER SHIFT', 'Jml Transaksi', 'Total'],
    ...(summaryData?.shift_breakdown || []).map((row) => [
      row.shift_name,
      Number(row.tx_count),
      Number(row.total),
    ]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');

  // Sheet 2: Detail Transaksi Lengkap
  const txRows = (exportData?.transactions || []).map((row, idx) => ({
    No: idx + 1,
    'No. Invoice': row.invoice_number,
    Tanggal: formatDateTime(row.transaction_date),
    Shift: row.shift_name,
    Kasir: row.cashier_name,
    'Metode Bayar': row.payment_method,
    'Nama Produk': row.product_name,
    'Jenis Produk': row.product_type === 'titipan' ? 'Titipan' : 'Buatan Sendiri',
    Penitip: row.consignor_name || '-',
    Qty: Number(row.qty),
    'Harga Modal/Setor': Number(row.cost_price),
    'Harga Jual': Number(row.sell_price),
    'Subtotal Item': Number(row.item_subtotal),
    'Laba Item': Number(row.item_profit),
    'Diskon Nota': Number(row.discount),
    'Total Nota': Number(row.total_amount),
  }));
  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length ? txRows : [{ Info: 'Tidak ada data transaksi pada periode ini' }]
  );
  XLSX.utils.book_append_sheet(wb, wsTx, 'Detail Transaksi');

  // Sheet 3: Detail Penitipan & Settlement
  const consRows = (exportData?.consignments || []).map((row, idx) => ({
    No: idx + 1,
    'Kode Titip': row.consignment_code,
    Tanggal: formatDate(row.consignment_date),
    Shift: row.shift_name,
    Penitip: row.consignor_name,
    Status: row.status === 'settled' ? 'Selesai' : 'Aktif',
    'Status Bayar': row.payment_status === 'paid' ? 'Lunas' : 'Belum Dibayar',
    'Nama Kue': row.product_name,
    Kategori: row.category,
    'Qty Titip': Number(row.qty_in),
    'Qty Terjual': Number(row.qty_sold),
    'Qty Sisa/Retur': Number(row.qty_returned),
    'Harga Setor': Number(row.cost_price),
    'Harga Jual': Number(row.sell_price),
    'Hak Penitip': Number(row.subtotal_payout),
    'Laba Toko': Number(row.subtotal_profit),
  }));
  const wsCons = XLSX.utils.json_to_sheet(
    consRows.length ? consRows : [{ Info: 'Tidak ada data penitipan pada periode ini' }]
  );
  XLSX.utils.book_append_sheet(wb, wsCons, 'Detail Penitipan');

  // Sheet 4: Rekap Per Penitip
  const consignorRows = (summaryData?.consignor_recap || []).map((row, idx) => ({
    No: idx + 1,
    'Nama Penitip': row.consignor_name,
    'Jumlah Setoran': Number(row.batch_count),
    'Total Titip': Number(row.total_titip),
    'Total Terjual': Number(row.total_sold),
    'Total Retur': Number(row.total_returned),
    'Total Hak Penitip': Number(row.total_payout),
    'Belum Dibayar': Number(row.unpaid_payout),
    'Laba Toko': Number(row.total_store_profit),
  }));
  const wsConsignor = XLSX.utils.json_to_sheet(
    consignorRows.length ? consignorRows : [{ Info: 'Tidak ada rekap penitip pada periode ini' }]
  );
  XLSX.utils.book_append_sheet(wb, wsConsignor, 'Rekap Penitip');

  const safeName = filename || `Laporan_Toko_Kue_Maman_${filters.start_date}_${filters.end_date}.xlsx`;
  XLSX.writeFile(wb, safeName);
}
