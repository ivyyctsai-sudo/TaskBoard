import React from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput';

interface VoiceInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  multiline?: boolean;
  rows?: number;
  id?: string;
  className?: string;
  autoFocus?: boolean;
}

export const VoiceInput: React.FC<VoiceInputProps> = ({
  value,
  onChange,
  placeholder,
  label,
  multiline = false,
  rows = 3,
  id,
  className = '',
  autoFocus = false,
}) => {
  const { isSupported, isListening, error, toggleListening } = useVoiceInput((transcript) => {
    const prefix = value && !value.endsWith(' ') && !value.endsWith('\n') ? ' ' : '';
    onChange(`${value}${prefix}${transcript}`);
  });

  const sharedInputClass =
    'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20';

  return (
    <div className={`space-y-1 ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-slate-600">
          {label}
        </label>
      )}
      <div className="relative">
        {multiline ? (
          <textarea
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            rows={rows}
            autoFocus={autoFocus}
            className={sharedInputClass}
          />
        ) : (
          <input
            id={id}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            autoFocus={autoFocus}
            className={sharedInputClass}
          />
        )}
        {isSupported && (
          <button
            type="button"
            onClick={toggleListening}
            aria-label={isListening ? '停止語音輸入' : '語音輸入'}
            title={isListening ? '點擊停止' : '點擊開始語音輸入'}
            className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg transition ${
              isListening
                ? 'animate-pulse bg-red-500 text-white shadow'
                : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-600'
            }`}
          >
            {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-amber-600">{error}</p>}
    </div>
  );
};
