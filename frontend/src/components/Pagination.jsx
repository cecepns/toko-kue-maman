import { ChevronLeft, ChevronRight } from 'lucide-react';
import SelectField from './SelectField';

const LIMIT_OPTIONS = [
  { value: 10, label: '10 / hal' },
  { value: 25, label: '25 / hal' },
  { value: 50, label: '50 / hal' },
  { value: 100, label: '100 / hal' },
];

export default function Pagination({ pagination, onPageChange, onLimitChange }) {
  const { page = 1, limit = 10, total = 0, totalPages = 1 } = pagination || {};

  const getPageNumbers = () => {
    const pages = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i += 1) {
      pages.push(i);
    }
    return pages;
  };

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-stone-200">
      <div className="flex items-center gap-3 text-sm text-stone-600">
        <span>
          Total <strong className="text-stone-900">{total}</strong> data
        </span>
        <div className="w-32">
          <SelectField
            options={LIMIT_OPTIONS}
            value={limit}
            onChange={(val) => onLimitChange(Number(val) || 10)}
            isSearchable={false}
            menuPlacement="top"
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev
        </button>

        {getPageNumbers().map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`w-9 h-9 text-sm font-medium rounded-lg border transition ${
              p === page
                ? 'bg-bakery-600 text-white border-bakery-600 shadow-xs'
                : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
            }`}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
