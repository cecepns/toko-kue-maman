import DatePicker from 'react-datepicker';
import { Calendar } from 'lucide-react';

export default function DatePickerField({
  label,
  selected,
  onChange,
  placeholder = 'Pilih tanggal',
  required = false,
  isClearable = false,
  minDate,
  maxDate,
}) {
  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium text-stone-700 mb-1">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <DatePicker
          selected={selected}
          onChange={onChange}
          dateFormat="dd/MM/yyyy"
          placeholderText={placeholder}
          isClearable={isClearable}
          minDate={minDate}
          maxDate={maxDate}
          className="w-full h-10 pl-9 pr-3 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-600 bg-white"
        />
        <Calendar className="w-4 h-4 text-stone-400 absolute left-3 top-3 pointer-events-none" />
      </div>
    </div>
  );
}
