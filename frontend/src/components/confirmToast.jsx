import toast from 'react-hot-toast';
import { AlertTriangle } from 'lucide-react';

export function confirmToast({
  title = 'Konfirmasi Hapus',
  message = 'Apakah Anda yakin ingin melanjutkan?',
  confirmText = 'Ya, Lanjutkan',
  cancelText = 'Batal',
  onConfirm,
}) {
  toast.custom(
    (t) => (
      <div
        className={`${
          t.visible ? 'animate-enter' : 'animate-leave'
        } max-w-sm w-full bg-white shadow-xl rounded-xl border border-stone-200 p-4 pointer-events-auto`}
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-stone-900">{title}</h4>
            <p className="text-xs text-stone-600 mt-1">{message}</p>
            <div className="flex items-center justify-end gap-2 mt-3">
              <button
                type="button"
                onClick={() => toast.dismiss(t.id)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-50"
              >
                {cancelText}
              </button>
              <button
                type="button"
                onClick={async () => {
                  toast.dismiss(t.id);
                  if (onConfirm) await onConfirm();
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700"
              >
                {confirmText}
              </button>
            </div>
          </div>
        </div>
      </div>
    ),
    { duration: Infinity }
  );
}
