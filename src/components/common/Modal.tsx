import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  headerExtra?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ open, title, onClose, children, headerExtra }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[1px] md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl md:max-w-2xl md:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5">
          <h3 className="truncate text-base font-bold text-slate-900">{title}</h3>
          <div className="flex items-center gap-2">
            {headerExtra}
            <button
              type="button"
              aria-label="關閉視窗"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-safe">{children}</div>
      </div>
    </div>
  );
};
