import { useRef } from 'react';
import AsyncSelect from 'react-select/async';
import { requestGet } from '../utils/request';
import { selectCustomStyles } from './SelectField';

export default function AsyncApiSelect({
  label,
  endpoint,
  queryParams = {},
  mapOption,
  value,
  onChange,
  placeholder = 'Ketik untuk mencari...',
  isClearable = true,
  isDisabled = false,
  error,
  required = false,
}) {
  const timerRef = useRef(null);

  const loadOptions = (inputValue) =>
    new Promise((resolve) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        try {
          const res = await requestGet(endpoint, {
            search: inputValue,
            limit: 20,
            page: 1,
            ...queryParams,
          });
          const items = res?.data || [];
          resolve(items.map(mapOption));
        } catch {
          resolve([]);
        }
      }, 300);
    });

  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium text-stone-700 mb-1">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <AsyncSelect
        cacheOptions
        defaultOptions
        loadOptions={loadOptions}
        value={value || null}
        onChange={(opt) => onChange(opt)}
        placeholder={placeholder}
        isClearable={isClearable}
        isDisabled={isDisabled}
        styles={selectCustomStyles}
        menuPosition="fixed"
        menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
        loadingMessage={() => 'Mencari data...'}
        noOptionsMessage={({ inputValue }) =>
          inputValue ? `Tidak ditemukan "${inputValue}"` : 'Ketik untuk mencari...'
        }
      />
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
