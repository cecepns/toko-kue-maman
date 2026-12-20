import Select from 'react-select';

export const selectCustomStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: '40px',
    borderRadius: '0.5rem',
    borderColor: state.isFocused ? '#d97706' : '#d6d3d1',
    boxShadow: state.isFocused ? '0 0 0 2px rgba(217, 119, 6, 0.2)' : 'none',
    '&:hover': {
      borderColor: '#d97706',
    },
    fontSize: '0.875rem',
    backgroundColor: state.isDisabled ? '#f5f5f4' : '#ffffff',
  }),
  menu: (base) => ({
    ...base,
    zIndex: 9999,
    borderRadius: '0.5rem',
    overflow: 'hidden',
    fontSize: '0.875rem',
  }),
  menuPortal: (base) => ({
    ...base,
    zIndex: 9999,
  }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected
      ? '#d97706'
      : state.isFocused
      ? '#fef3c7'
      : '#ffffff',
    color: state.isSelected ? '#ffffff' : '#292524',
    cursor: 'pointer',
  }),
};

export default function SelectField({
  label,
  options = [],
  value,
  onChange,
  placeholder = 'Pilih...',
  isClearable = false,
  isSearchable = true,
  isDisabled = false,
  error,
  required = false,
  menuPlacement = 'auto',
}) {
  const selectedOption =
    options.find((opt) => String(opt.value) === String(value)) || null;

  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium text-stone-700 mb-1">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <Select
        options={options}
        value={selectedOption}
        onChange={(opt) => onChange(opt ? opt.value : '')}
        placeholder={placeholder}
        isClearable={isClearable}
        isSearchable={isSearchable}
        isDisabled={isDisabled}
        styles={selectCustomStyles}
        menuPlacement={menuPlacement}
        menuPosition="fixed"
        menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
        noOptionsMessage={() => 'Tidak ada pilihan'}
      />
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
