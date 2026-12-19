import React from 'react';
import type { Priority } from '../../types/models';

interface PrioritySelectorProps {
  value: Priority;
  onChange: (p: Priority) => void;
  label?: string;
}

const ITEMS: Array<{ value: Priority; label: string; activeCls: string }> = [
  { value: 'high', label: '🔴 高', activeCls: 'border-red-500 bg-red-50 text-red-700 font-semibold' },
  { value: 'medium', label: '🟡 中', activeCls: 'border-amber-500 bg-amber-50 text-amber-800 font-semibold' },
  { value: 'low', label: '🟢 低', activeCls: 'border-emerald-500 bg-emerald-50 text-emerald-700 font-semibold' },
];

export const PrioritySelector: React.FC<PrioritySelectorProps> = ({
  value,
  onChange,
  label = '優先級',
}) => {
  return (
    <div className="space-y-1.5">
      {label && <div className="text-xs font-semibold text-slate-600">{label}</div>}
      <div className="grid grid-cols-3 gap-2">
        {ITEMS.map((item) => {
          const active = value === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(item.value)}
              className={`min-h-[40px] rounded-xl border text-xs transition ${
                active
                  ? item.activeCls
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
