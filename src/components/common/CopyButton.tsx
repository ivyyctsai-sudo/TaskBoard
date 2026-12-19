import React from 'react';
import { Copy } from 'lucide-react';
import { useTaskBoard } from '../../hooks/useTaskBoard';

interface CopyButtonProps {
  text: string;
  label?: string;
  toastMessage?: string;
  className?: string;
}

export const CopyButton: React.FC<CopyButtonProps> = ({
  text,
  label = '一鍵複製',
  toastMessage = '已複製到剪貼簿',
  className = '',
}) => {
  const { copyWithToast } = useTaskBoard();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void copyWithToast(text, toastMessage);
      }}
      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-95 ${className}`}
    >
      <Copy className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
};
