import { Inbox } from 'lucide-react';

export default function EmptyState({
  title = 'Belum ada data',
  description = 'Data yang Anda cari tidak ditemukan atau masih kosong.',
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-12 h-12 rounded-2xl bg-bakery-100 text-bakery-700 flex items-center justify-center mb-3">
        <Inbox className="w-6 h-6" />
      </div>
      <h4 className="text-base font-semibold text-stone-800">{title}</h4>
      <p className="text-sm text-stone-500 max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
