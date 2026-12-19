import React from 'react';

export interface ChipOption {
  value: string;
  label: string;
}

interface ChipSelectorProps {
  label?: string;
  options: Array<string | ChipOption>;
  selected: string[] | string;
  onChange: (next: string[] | string) => void;
  multiple?: boolean;
  allowClear?: boolean;
  emptyText?: string;
}

export const ChipSelector: React.FC<ChipSelectorProps> = ({
  label,
  options,
  selected,
  onChange,
  multiple = false,
  allowClear = true,
  emptyText = '尚未設定選項',
}) => {
  const normalizedOptions: ChipOption[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );

  const selectedSet = new Set(Array.isArray(selected) ? selected : selected ? [selected] : []);

  const handleToggle = (val: string) => {
    if (multiple) {
      const current = Array.isArray(selected) ? selected : selected ? [selected] : [];
      if (current.includes(val)) {
        onChange(current.filter((x) => x !== val));
      } else {
        onChange([...current, val]);
      }
      return;
    }

    if (selectedSet.has(val) && allowClear) {
      onChange('');
    } else {
      onChange(val);
    }
  };

  return (
    <div className="space-y-1.5">
      {label && <div className="text-xs font-semibold text-slate-600">{label}</div>}
      {normalizedOptions.length === 0 ? (
        <p className="text-xs text-slate-400">{emptyText}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {normalizedOptions.map((opt) => {
            const active = selectedSet.has(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => handleToggle(opt.value)}
                className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-medium transition active:scale-95 ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/60'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
