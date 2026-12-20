import { format, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

export function formatRupiah(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatNumber(value) {
  return new Intl.NumberFormat('id-ID').format(Number(value) || 0);
}

export function formatDate(dateVal, pattern = 'dd MMM yyyy') {
  if (!dateVal) return '-';
  try {
    const d = typeof dateVal === 'string' ? parseISO(dateVal.replace(' ', 'T')) : dateVal;
    return format(d, pattern, { locale: idLocale });
  } catch {
    return String(dateVal);
  }
}

export function formatDateTime(dateVal) {
  return formatDate(dateVal, 'dd MMM yyyy HH:mm');
}

export function toYMD(dateObj) {
  if (!dateObj) return '';
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
