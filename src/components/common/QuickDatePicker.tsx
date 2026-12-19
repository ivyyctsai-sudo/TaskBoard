import React from 'react';
import { Calendar } from 'lucide-react';
import { getQuickDatePreset, getTodayTaipei, type QuickDatePreset } from '../../domain/dateUtils';

interface QuickDatePickerProps {
  label?: string;
  value: string;
  onChange: (nextDate: string) => void;
}

const PRESETS: Array<{ key: QuickDatePreset; label: string }> = [
  { key: 'today', label: '今天' },
  { key: 'tomorrow', label: '明天' },
  { key: 'plus3', label: '+3天' },
  { key: 'this_friday', label: '本週五' },
  { key: 'next_monday', label: '下週一' },
];

export const QuickDatePicker: React.FC<QuickDatePickerProps> = ({
  label = '到期 / 催辦日',
  value,
  onChange,
}) => {
  const todayStr = getTodayTaipei();

  return (
    <div className="space-y-1.5">
      {label && <div className="text-xs font-semibold text-slate-600">{label}</div>}
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((p) => {
          const target = getQuickDatePreset(p.key, todayStr);
          const active = value === target;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => onChange(target)}
              className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
              }`}
            >
              {p.label}
            </button>
          );
        })}
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="min-h-[36px] rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200"
          >
            清除
          </button>
        )}
        <label className="relative inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="date"
            aria-label={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="bg-transparent text-xs focus:outline-none"
          />
        </label>
      </div>
    </div>
  );
};
