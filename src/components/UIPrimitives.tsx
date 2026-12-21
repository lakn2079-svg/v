import React, { useEffect } from 'react';
import { X, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { BookStatus, BorrowStatus, Language } from '../types/library';
import { t } from '../lib/i18n';

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2B47]/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-xl border border-slate-200 shadow-2xl max-h-[90vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-semibold text-[#163A5F]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#163A5F] hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  loading = false,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-lg bg-red-50 text-[#E74C3C] shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-slate-600 leading-relaxed pt-1">{message}</p>
      </div>
      <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className="px-4 py-2 text-sm font-medium text-white bg-[#E74C3C] hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;
  const colorClass =
    toast.type === 'success'
      ? 'bg-[#22A06B] text-white'
      : toast.type === 'error'
      ? 'bg-[#E74C3C] text-white'
      : 'bg-[#163A5F] text-white';

  return (
    <div className="fixed bottom-5 right-5 z-[60] max-w-sm no-print">
      <div className={`flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg ${colorClass}`}>
        {toast.type === 'success' ? (
          <CheckCircle2 className="w-4 h-4 shrink-0" />
        ) : toast.type === 'error' ? (
          <AlertTriangle className="w-4 h-4 shrink-0" />
        ) : (
          <Info className="w-4 h-4 shrink-0" />
        )}
        <span className="text-sm font-medium leading-snug">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="ml-auto opacity-80 hover:opacity-100"
          aria-label="Dismiss notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// Zero-pill clean unboxed status text with subtle semantic color + explicit text label
export function BorrowStatusText({ status, lang }: { status: BorrowStatus; lang: Language }) {
  const dict = t(lang);
  const colorMap: Record<BorrowStatus, string> = {
    pending: 'text-amber-700',
    approved: 'text-[#2563EB]',
    borrowed: 'text-[#163A5F]',
    returned: 'text-[#22A06B]',
    overdue: 'text-[#E74C3C]',
    rejected: 'text-slate-500',
  };
  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${colorMap[status]}`}>
      {dict.borrowStatuses[status]}
    </span>
  );
}

export function BookStatusText({ status, lang }: { status: BookStatus; lang: Language }) {
  const dict = t(lang);
  const colorMap: Record<BookStatus, string> = {
    available: 'text-[#22A06B]',
    low_stock: 'text-amber-700',
    out_of_stock: 'text-[#E74C3C]',
    archived: 'text-slate-500',
  };
  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${colorMap[status]}`}>
      {dict.bookStatuses[status]}
    </span>
  );
}

export function Pagination({
  page,
  totalPages,
  onChange,
  lang,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
  lang: Language;
}) {
  const dict = t(lang);
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between pt-4 mt-2 border-t border-slate-100 text-xs text-slate-600 no-print">
      <span className="tabular-nums">
        {dict.pageOf} {page} / {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium transition-colors"
        >
          {dict.prev}
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium transition-colors"
        >
          {dict.next}
        </button>
      </div>
    </div>
  );
}
