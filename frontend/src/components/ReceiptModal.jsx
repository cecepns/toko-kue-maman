import { useState } from 'react';
import toast from 'react-hot-toast';
import { Bluetooth, Printer } from 'lucide-react';
import Modal from './Modal';
import { formatDateTime, formatRupiah } from '../utils/format';
import {
  connectBluetoothPrinter,
  getPrinterStatus,
  printTransactionThermal,
} from '../utils/thermalPrinter';

export default function ReceiptModal({ isOpen, onClose, transaction, settings }) {
  const [printing, setPrinting] = useState(false);

  if (!transaction) return null;

  const handleBluetoothPrint = async () => {
    setPrinting(true);
    try {
      const status = getPrinterStatus();
      if (!status.connected) {
        await connectBluetoothPrinter();
      }
      await printTransactionThermal(transaction, settings);
      toast.success('Struk berhasil dicetak ke Printer Thermal Bluetooth!');
    } catch (err) {
      toast.error(err.message || 'Gagal mencetak ke printer Bluetooth');
    } finally {
      setPrinting(false);
    }
  };

  const handleBrowserPrint = () => {
    window.print();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Struk Transaksi"
      subtitle={transaction.invoice_number}
      size="sm"
    >
      <div
        id="thermal-receipt-print"
        className="bg-stone-50 border border-dashed border-stone-300 rounded-xl p-4 font-mono text-xs text-stone-800 space-y-2"
      >
        <div className="text-center border-b border-dashed border-stone-300 pb-2">
          <p className="font-bold text-sm uppercase">{settings?.store_name || 'Toko Kue Maman'}</p>
          {settings?.store_address && <p>{settings.store_address}</p>}
          {settings?.store_phone && <p>Telp: {settings.store_phone}</p>}
        </div>

        <div className="space-y-0.5 border-b border-dashed border-stone-300 pb-2">
          <div className="flex justify-between">
            <span>No:</span>
            <span>{transaction.invoice_number}</span>
          </div>
          <div className="flex justify-between">
            <span>Tgl:</span>
            <span>{formatDateTime(transaction.transaction_date)}</span>
          </div>
          <div className="flex justify-between">
            <span>Kasir:</span>
            <span>{transaction.cashier_name}</span>
          </div>
          <div className="flex justify-between">
            <span>Shift:</span>
            <span>{transaction.shift_name}</span>
          </div>
          <div className="flex justify-between">
            <span>Bayar:</span>
            <span>{transaction.payment_method}</span>
          </div>
        </div>

        <div className="space-y-1.5 border-b border-dashed border-stone-300 pb-2">
          {(transaction.items || []).map((item, i) => (
            <div key={i}>
              <p className="font-semibold">{item.product_name}</p>
              <div className="flex justify-between text-stone-600">
                <span>
                  {item.qty} x {formatRupiah(item.sell_price)}
                </span>
                <span className="text-stone-900 font-medium">{formatRupiah(item.subtotal)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatRupiah(transaction.subtotal)}</span>
          </div>
          {Number(transaction.discount) > 0 && (
            <div className="flex justify-between text-red-600">
              <span>Diskon</span>
              <span>-{formatRupiah(transaction.discount)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-sm pt-1 border-t border-dashed border-stone-300">
            <span>TOTAL</span>
            <span>{formatRupiah(transaction.total_amount)}</span>
          </div>
          <div className="flex justify-between">
            <span>Bayar</span>
            <span>{formatRupiah(transaction.paid_amount)}</span>
          </div>
          <div className="flex justify-between">
            <span>Kembali</span>
            <span>{formatRupiah(transaction.change_amount)}</span>
          </div>
        </div>

        <p className="text-center pt-2 border-t border-dashed border-stone-300 text-stone-600">
          {settings?.receipt_footer || 'Terima kasih sudah berbelanja!'}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-4">
        <button
          type="button"
          onClick={handleBluetoothPrint}
          disabled={printing}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bakery-600 text-white text-sm font-medium hover:bg-bakery-700 disabled:opacity-50 transition"
        >
          <Bluetooth className="w-4 h-4" />
          {printing ? 'Mencetak...' : 'Cetak BT Thermal'}
        </button>
        <button
          type="button"
          onClick={handleBrowserPrint}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 text-sm font-medium hover:bg-stone-50 transition"
        >
          <Printer className="w-4 h-4" />
          Print Biasa
        </button>
      </div>
    </Modal>
  );
}
