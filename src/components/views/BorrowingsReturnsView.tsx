import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Check, X, RotateCcw, Trash2 } from 'lucide-react';
import type {
  Book,
  Borrowing,
  Language,
  ReturnRecord,
  SafeUser,
  Student,
  Teacher,
} from '../../types/library';
import { apiRequest } from '../../lib/api';
import { t } from '../../lib/i18n';
import { BorrowStatusText, Modal, Pagination } from '../UIPrimitives';

// =====================================================================
// BORROWINGS VIEW
// =====================================================================
export function BorrowingsView({
  user,
  lang,
  onNotify,
  onDataChanged,
}: {
  user: SafeUser;
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onDataChanged: () => void;
}) {
  const dict = t(lang);
  const isStaff = user.role === 'admin' || user.role === 'librarian';

  const [borrowings, setBorrowings] = useState<Borrowing[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [borrowerType, setBorrowerType] = useState<'student' | 'teacher'>('student');
  const [borrowerId, setBorrowerId] = useState<number>(1);
  const [borrowDate, setBorrowDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState('');
  const [issueImmediately, setIssueImmediately] = useState(true);
  const [lines, setLines] = useState<Array<{ bookId: number; quantity: number }>>([{ bookId: 0, quantity: 1 }]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [brw, bks] = await Promise.all([
        apiRequest<Borrowing[]>('/api/borrowings'),
        apiRequest<Book[]>('/api/books'),
      ]);
      setBorrowings(brw);
      setBooks(bks);
      if (isStaff) {
        const [stus, tchs] = await Promise.all([
          apiRequest<Student[]>('/api/students'),
          apiRequest<Teacher[]>('/api/teachers'),
        ]);
        setStudents(stus);
        setTeachers(tchs);
        if (stus[0] && borrowerId === 1) setBorrowerId(stus[0].id);
      }
      const firstAvail = bks.find((b) => b.availableQuantity > 0);
      if (firstAvail) setLines([{ bookId: firstAvail.id, quantity: 1 }]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load borrowings.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return borrowings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.borrowCode.toLowerCase().includes(q) ||
        (b.borrowerName || '').toLowerCase().includes(q) ||
        (b.borrowerNameKm || '').toLowerCase().includes(q) ||
        b.items.some((i) => (i.bookTitle || '').toLowerCase().includes(q))
      );
    });
  }, [borrowings, statusFilter, search]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/borrowings', {
        method: 'POST',
        body: JSON.stringify({
          borrowerType,
          borrowerId,
          borrowDate,
          dueDate,
          notes,
          issueImmediately: isStaff ? issueImmediately : false,
          items: lines.filter((l) => l.bookId > 0),
        }),
      });
      onNotify('success', lang === 'km' ? 'បានកត់ត្រាសំណើខ្ចីជោគជ័យ' : 'Borrowing record created.');
      setModalOpen(false);
      setNotes('');
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to submit.');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id: number, issueNow: boolean) => {
    try {
      await apiRequest(`/api/borrowings/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ issueNow }),
      });
      onNotify('success', issueNow ? (lang === 'km' ? 'បានប្រគល់សៀវភៅ' : 'Book issued and stock updated.') : (lang === 'km' ? 'បានអនុម័តសំណើ' : 'Request approved.'));
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleReject = async (id: number) => {
    try {
      await apiRequest(`/api/borrowings/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Rejected by librarian' }),
      });
      onNotify('info', lang === 'km' ? 'បានបដិសេធសំណើ' : 'Request rejected.');
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const availableBooks = books.filter((b) => b.availableQuantity > 0);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder={lang === 'km' ? 'ស្វែងរកលេខប័ណ្ណ ឬឈ្មោះ...' : 'Search loan ID, borrower, book...'}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-[#F5F7FA]/60 text-[#163A5F]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F5F7FA] rounded-lg">
            {(['all', 'pending', 'approved', 'borrowed', 'overdue', 'returned'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => { setStatusFilter(st); setPage(1); }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st ? 'bg-white text-[#163A5F] shadow-sm' : 'text-slate-500 hover:text-[#163A5F]'
                }`}
              >
                {st === 'all' ? dict.all : dict.borrowStatuses[st]}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{isStaff ? dict.newBorrowing : dict.requestBorrow}</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.borrowCode}</th>
                <th className="py-3 px-3 font-medium">{dict.borrower}</th>
                <th className="py-3 px-3 font-medium">{dict.navBooks}</th>
                <th className="py-3 px-3 font-medium">{dict.borrowDate}</th>
                <th className="py-3 px-3 font-medium">{dict.dueDate}</th>
                <th className="py-3 px-3 font-medium">{dict.status}</th>
                {isStaff && <th className="py-3 px-5 font-medium text-right">{dict.actions}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">{dict.noResults}</td></tr>
              ) : (
                paginated.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F5F7FA]/60">
                    <td className="py-3 px-5 tabular-nums font-medium text-[#163A5F] whitespace-nowrap">{b.borrowCode}</td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-[#163A5F] whitespace-nowrap">
                        {lang === 'km' ? b.borrowerNameKm || b.borrowerName : b.borrowerName}
                      </p>
                      <p className="text-[11px] text-slate-400">{dict.roles[b.borrowerType]} · {b.borrowerCode}</p>
                    </td>
                    <td className="py-3 px-3 max-w-[240px]">
                      <p className="text-slate-700 truncate">
                        {b.items.map((i) => `${lang === 'km' ? i.bookTitleKm || i.bookTitle : i.bookTitle} (×${i.quantity})`).join(', ')}
                      </p>
                    </td>
                    <td className="py-3 px-3 tabular-nums text-slate-500 whitespace-nowrap">{b.borrowDate}</td>
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                      <span className={b.status === 'overdue' ? 'text-[#E74C3C] font-semibold' : 'text-slate-600'}>
                        {b.dueDate}
                      </span>
                      {(b.overdueDays || 0) > 0 && (
                        <span className="block text-[10px] text-[#E74C3C]">{b.overdueDays} {dict.daysLate}</span>
                      )}
                    </td>
                    <td className="py-3 px-3"><BorrowStatusText status={b.status} lang={lang} /></td>
                    {isStaff && (
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {b.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(b.id, true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#22A06B] text-white text-[11px] font-medium hover:bg-emerald-700"
                              >
                                <Check className="w-3 h-3" />
                                <span>{dict.approve}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(b.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-[#E74C3C] text-[11px] font-medium hover:bg-red-50"
                              >
                                <X className="w-3 h-3" />
                                <span>{dict.reject}</span>
                              </button>
                            </>
                          )}
                          {b.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleApprove(b.id, true)}
                              className="px-2.5 py-1 rounded-md bg-[#2563EB] text-white text-[11px] font-medium hover:bg-[#1D4ED8]"
                            >
                              {dict.issueBook}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 pb-4">
          <Pagination page={page} totalPages={totalPages} onChange={setPage} lang={lang} />
        </div>
      </div>

      {/* Create Borrowing / Request Modal */}
      <Modal open={modalOpen} title={isStaff ? dict.newBorrowing : dict.requestBorrow} onClose={() => setModalOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-4">
          {isStaff && (
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.role}</label>
                <select
                  value={borrowerType}
                  onChange={(e) => {
                    const next = e.target.value as 'student' | 'teacher';
                    setBorrowerType(next);
                    setBorrowerId(next === 'student' ? students[0]?.id || 0 : teachers[0]?.id || 0);
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="student">{dict.roles.student}</option>
                  <option value="teacher">{dict.roles.teacher}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.borrower} *</label>
                <select
                  value={borrowerId}
                  onChange={(e) => setBorrowerId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  {(borrowerType === 'student' ? students : teachers).map((p) => (
                    <option key={p.id} value={p.id}>
                      {lang === 'km' ? p.fullNameKm || p.fullName : p.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#163A5F]">{dict.navBooks} *</label>
              <button
                type="button"
                onClick={() => setLines([...lines, { bookId: availableBooks[0]?.id || 0, quantity: 1 }])}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                + {dict.addAnotherBook}
              </button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={line.bookId}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], bookId: Number(e.target.value) };
                    setLines(next);
                  }}
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value={0}>-- Select book --</option>
                  {availableBooks.map((bk) => (
                    <option key={bk.id} value={bk.id}>
                      {lang === 'km' ? bk.titleKm || bk.title : bk.title} ({bk.availableQuantity} left)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={line.quantity}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                    setLines(next);
                  }}
                  className="w-16 px-2.5 py-2 text-xs rounded-lg border border-slate-200 tabular-nums"
                />
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    className="p-2 text-slate-400 hover:text-[#E74C3C]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.borrowDate}</label>
              <input type="date" value={borrowDate} onChange={(e) => setBorrowDate(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.dueDate}</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.notes}</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>

          {isStaff && (
            <label className="flex items-center gap-2 text-xs text-[#163A5F] cursor-pointer">
              <input
                type="checkbox"
                checked={issueImmediately}
                onChange={(e) => setIssueImmediately(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>{dict.issueImmediately}</span>
            </label>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">{dict.cancel}</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg">{saving ? dict.loading : dict.create}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// =====================================================================
// RETURNS VIEW
// =====================================================================
export function ReturnsView({
  lang,
  onNotify,
  onDataChanged,
}: {
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onDataChanged: () => void;
}) {
  const dict = t(lang);
  const [activeLoans, setActiveLoans] = useState<Borrowing[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<Borrowing | null>(null);
  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [conditionNote, setConditionNote] = useState<'good' | 'fair' | 'damaged' | 'lost'>('good');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [brws, rets] = await Promise.all([
        apiRequest<Borrowing[]>('/api/borrowings'),
        apiRequest<ReturnRecord[]>('/api/returns'),
      ]);
      setActiveLoans(brws.filter((b) => b.status === 'borrowed' || b.status === 'overdue'));
      setReturnsList(rets);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load returns.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredActive = activeLoans.filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      b.borrowCode.toLowerCase().includes(q) ||
      (b.borrowerName || '').toLowerCase().includes(q) ||
      (b.borrowerNameKm || '').toLowerCase().includes(q)
    );
  });

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    try {
      await apiRequest('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          borrowingId: target.id,
          returnDate,
          conditionNote,
          remarks,
        }),
      });
      onNotify('success', lang === 'km' ? 'បានកត់ត្រាការសងសៀវភៅ និងបញ្ចូលស្តុកវិញ' : 'Book returned and available quantity restored.');
      setTarget(null);
      setRemarks('');
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Return failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Active & Overdue Loans Awaiting Return */}
      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[#163A5F]">
            {lang === 'km' ? 'សៀវភៅកំពុងខ្ចី និងហួសកាលកំណត់' : 'Active & Overdue Loans'} ({filteredActive.length})
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.search}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-[#F5F7FA]/60"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.borrowCode}</th>
                <th className="py-3 px-3 font-medium">{dict.borrower}</th>
                <th className="py-3 px-3 font-medium">{dict.navBooks}</th>
                <th className="py-3 px-3 font-medium">{dict.dueDate}</th>
                <th className="py-3 px-3 font-medium">{dict.overdueDays}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredActive.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">{dict.noResults}</td></tr>
              ) : (
                filteredActive.map((loan) => (
                  <tr key={loan.id} className="hover:bg-[#F5F7FA]/60">
                    <td className="py-3 px-5 tabular-nums font-medium text-[#163A5F] whitespace-nowrap">{loan.borrowCode}</td>
                    <td className="py-3 px-3 font-semibold text-[#163A5F] whitespace-nowrap">
                      {lang === 'km' ? loan.borrowerNameKm || loan.borrowerName : loan.borrowerName}
                    </td>
                    <td className="py-3 px-3 text-slate-600 max-w-[220px] truncate">
                      {loan.items.map((i) => (lang === 'km' ? i.bookTitleKm || i.bookTitle : i.bookTitle)).join(', ')}
                    </td>
                    <td className="py-3 px-3 tabular-nums text-slate-600 whitespace-nowrap">{loan.dueDate}</td>
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                      {(loan.overdueDays || 0) > 0 ? (
                        <span className="font-semibold text-[#E74C3C]">{loan.overdueDays} {dict.daysLate}</span>
                      ) : (
                        <span className="text-[#22A06B]">{dict.onTime}</span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setTarget(loan);
                          setReturnDate(new Date().toISOString().slice(0, 10));
                          setConditionNote('good');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22A06B] text-white text-xs font-medium hover:bg-emerald-700"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{dict.markReturned}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Completed Return History */}
      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-[#163A5F]">
            {lang === 'km' ? 'ប្រវត្តិសងសៀវភៅរួចរាល់' : 'Completed Return Records'}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.borrowCode}</th>
                <th className="py-3 px-3 font-medium">{dict.borrower}</th>
                <th className="py-3 px-3 font-medium">{dict.returnDate}</th>
                <th className="py-3 px-3 font-medium">{dict.overdueDays}</th>
                <th className="py-3 px-3 font-medium">{dict.condition}</th>
                <th className="py-3 px-5 font-medium">{dict.processedBy}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {returnsList.map((r) => (
                <tr key={r.id} className="hover:bg-[#F5F7FA]/60">
                  <td className="py-3 px-5 tabular-nums font-medium text-[#163A5F] whitespace-nowrap">{r.borrowCode}</td>
                  <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                    {lang === 'km' ? r.borrowerNameKm || r.borrowerName : r.borrowerName}
                  </td>
                  <td className="py-3 px-3 tabular-nums text-slate-600 whitespace-nowrap">{r.returnDate}</td>
                  <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                    {r.overdueDays > 0 ? (
                      <span className="text-[#E74C3C] font-medium">{r.overdueDays} {dict.daysLate}</span>
                    ) : (
                      <span className="text-[#22A06B]">{dict.onTime}</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-600">{dict.conditions[r.conditionNote]}</td>
                  <td className="py-3 px-5 text-slate-500">{r.processedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(target)} title={`${dict.recordReturn} — ${target?.borrowCode || ''}`} onClose={() => setTarget(null)} maxWidth="max-w-md">
        {target && (
          <form onSubmit={handleConfirmReturn} className="space-y-4">
            <div className="p-3 rounded-lg bg-[#EAF3FA]/70 text-xs text-[#163A5F]">
              <p className="font-semibold">{lang === 'km' ? target.borrowerNameKm || target.borrowerName : target.borrowerName}</p>
              <p className="text-slate-600 mt-0.5">{target.items.map((i) => `${i.bookTitle} (×${i.quantity})`).join(', ')}</p>
              <p className="text-slate-500 tabular-nums mt-1">{dict.dueDate}: {target.dueDate}</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.returnDate}</label>
              <input type="date" required value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.condition}</label>
              <select value={conditionNote} onChange={(e) => setConditionNote(e.target.value as 'good' | 'fair' | 'damaged' | 'lost')} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white">
                <option value="good">{dict.conditions.good}</option>
                <option value="fair">{dict.conditions.fair}</option>
                <option value="damaged">{dict.conditions.damaged}</option>
                <option value="lost">{dict.conditions.lost}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.remarks}</label>
              <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setTarget(null)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">{dict.cancel}</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium text-white bg-[#22A06B] hover:bg-emerald-700 rounded-lg">{saving ? dict.loading : dict.markReturned}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
