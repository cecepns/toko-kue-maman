import EscPosEncoder from 'esc-pos-encoder';
import { formatDateTime, formatDate, formatNumber } from './format';

const COMMON_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
];

let connectedDevice = null;
let writeCharacteristic = null;

export function isBluetoothSupported() {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function getPrinterStatus() {
  const connected = Boolean(connectedDevice?.gatt?.connected && writeCharacteristic);
  return {
    connected,
    deviceName: connected ? connectedDevice.name || 'Printer Thermal BT' : null,
  };
}

export async function connectBluetoothPrinter() {
  if (!isBluetoothSupported()) {
    throw new Error('Browser tidak mendukung Web Bluetooth. Gunakan Chrome/Edge di Android, Mac, atau Windows.');
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: COMMON_PRINTER_SERVICES,
  });

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let writableChar = null;
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties.write || ch.properties.writeWithoutResponse) {
        writableChar = ch;
        break;
      }
    }
    if (writableChar) break;
  }

  if (!writableChar) {
    throw new Error('Karakteristik tulis printer tidak ditemukan pada perangkat Bluetooth ini');
  }

  connectedDevice = device;
  writeCharacteristic = writableChar;

  device.addEventListener('gattserverdisconnected', () => {
    writeCharacteristic = null;
  });

  return {
    connected: true,
    deviceName: device.name || 'Printer Thermal BT',
  };
}

export function disconnectBluetoothPrinter() {
  if (connectedDevice?.gatt?.connected) {
    connectedDevice.gatt.disconnect();
  }
  connectedDevice = null;
  writeCharacteristic = null;
}

async function sendBytesToPrinter(bytes) {
  if (!writeCharacteristic || !connectedDevice?.gatt?.connected) {
    throw new Error('Printer Bluetooth belum terhubung');
  }
  const chunkSize = 80;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    if (writeCharacteristic.properties.writeWithoutResponse) {
      await writeCharacteristic.writeValueWithoutResponse(chunk);
    } else {
      await writeCharacteristic.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
}

function padRow(left, right, width = 32) {
  const l = String(left);
  const r = String(right);
  const spaces = Math.max(1, width - l.length - r.length);
  return l + ' '.repeat(spaces) + r;
}

export async function printTestThermal(settings = {}) {
  const width = settings.printer_paper_width === '80mm' ? 48 : 32;
  const line = '-'.repeat(width);
  const encoder = new EscPosEncoder();

  const result = encoder
    .initialize()
    .align('center')
    .bold(true)
    .line(settings.store_name || 'Toko Kue Maman')
    .bold(false)
    .line(settings.store_address || '')
    .line(line)
    .line('TEST PRINT PRINTER THERMAL')
    .line('Koneksi Bluetooth Berhasil!')
    .line(formatDateTime(new Date()))
    .line(line)
    .newline()
    .newline()
    .cut()
    .encode();

  await sendBytesToPrinter(result);
}

export async function printTransactionThermal(tx, settings = {}) {
  const width = settings.printer_paper_width === '80mm' ? 48 : 32;
  const line = '-'.repeat(width);
  const encoder = new EscPosEncoder();

  encoder
    .initialize()
    .align('center')
    .bold(true)
    .line(settings.store_name || 'Toko Kue Maman')
    .bold(false);

  if (settings.store_address) encoder.line(settings.store_address);
  if (settings.store_phone) encoder.line(`Telp: ${settings.store_phone}`);

  encoder
    .line(line)
    .align('left')
    .line(`No    : ${tx.invoice_number}`)
    .line(`Tgl   : ${formatDateTime(tx.transaction_date)}`)
    .line(`Kasir : ${tx.cashier_name}`)
    .line(`Shift : ${tx.shift_name}`)
    .line(`Bayar : ${tx.payment_method}`)
    .line(line);

  for (const item of tx.items || []) {
    encoder.line(item.product_name);
    const left = `${item.qty} x ${formatNumber(item.sell_price)}`;
    const right = formatNumber(item.subtotal);
    encoder.line(padRow(left, right, width));
  }

  encoder.line(line);
  encoder.line(padRow('Subtotal', formatNumber(tx.subtotal), width));
  if (Number(tx.discount) > 0) {
    encoder.line(padRow('Diskon', `-${formatNumber(tx.discount)}`, width));
  }
  encoder
    .bold(true)
    .line(padRow('TOTAL', `Rp ${formatNumber(tx.total_amount)}`, width))
    .bold(false)
    .line(padRow('Bayar', `Rp ${formatNumber(tx.paid_amount)}`, width))
    .line(padRow('Kembali', `Rp ${formatNumber(tx.change_amount)}`, width))
    .line(line)
    .align('center')
    .line(settings.receipt_footer || 'Terima kasih sudah berbelanja!')
    .newline()
    .newline()
    .cut();

  await sendBytesToPrinter(encoder.encode());
}

export async function printConsignmentThermal(consignment, settings = {}) {
  const width = settings.printer_paper_width === '80mm' ? 48 : 32;
  const line = '-'.repeat(width);
  const encoder = new EscPosEncoder();

  encoder
    .initialize()
    .align('center')
    .bold(true)
    .line(settings.store_name || 'Toko Kue Maman')
    .bold(false)
    .line('NOTA PENITIPAN KUE')
    .line(line)
    .align('left')
    .line(`Kode    : ${consignment.consignment_code}`)
    .line(`Tanggal : ${formatDate(consignment.consignment_date)}`)
    .line(`Penitip : ${consignment.consignor_name}`)
    .line(`Shift   : ${consignment.shift_name}`)
    .line(`Status  : ${consignment.status === 'settled' ? 'SELESAI' : 'AKTIF'}`)
    .line(line);

  for (const item of consignment.items || []) {
    encoder.line(item.product_name);
    const detail = `Titip:${item.qty_in} Laku:${item.qty_sold} Sisa:${item.qty_returned}`;
    const payout = `Rp ${formatNumber(item.subtotal_payout)}`;
    encoder.line(padRow(detail, payout, width));
  }

  encoder
    .line(line)
    .bold(true)
    .line(padRow('HAK PENITIP', `Rp ${formatNumber(consignment.total_payout)}`, width))
    .bold(false)
    .line(padRow('Pembayaran', consignment.payment_status === 'paid' ? 'LUNAS' : 'BELUM BAYAR', width))
    .line(line)
    .align('center')
    .line('Simpan nota ini sebagai bukti.')
    .newline()
    .newline()
    .cut();

  await sendBytesToPrinter(encoder.encode());
}
