import React, { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Pencil, Trash2, History } from 'lucide-react';
import type { Borrowing, Category, Gender, Language, Student, Teacher } from '../../types/library';
import { apiRequest } from '../../lib/api';
import { t } from '../../lib/i18n';
import { BorrowStatusText, ConfirmDialog, Modal, Pagination } from '../UIPrimitives';

// =====================================================================
// STUDENTS VIEW
// =====================================================================
export function StudentsView({
  lang,
  onNotify,
  onDataChanged,
}: {
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onDataChanged: () => void;
}) {
  const dict = t(lang);
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    fullNameKm: '',
    gender: 'male' as Gender,
    dateOfBirth: '2010-01-01',
    grade: '10',
    className: '10A',
    phone: '',
    email: '',
    address: '',
  });
  const [historyTarget, setHistoryTarget] = useState<Student | null>(null);
  const [history, setHistory] = useState<Borrowing[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setStudents(await apiRequest<Student[]>('/api/students'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load students.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.fullNameKm.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q)
    );
  }, [students, search]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openHistory = async (stu: Student) => {
    setHistoryTarget(stu);
    try {
      setHistory(await apiRequest<Borrowing[]>(`/api/students/${stu.id}/history`));
    } catch {
      setHistory([]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/students/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        onNotify('success', lang === 'km' ? 'បានកែប្រែព័ត៌មានសិស្ស' : 'Student updated.');
      } else {
        await apiRequest('/api/students', { method: 'POST', body: JSON.stringify(form) });
        onNotify('success', lang === 'km' ? 'បានបន្ថែមសិស្សថ្មី' : 'Student added.');
      }
      setModalOpen(false);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/students/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', lang === 'km' ? 'បានលុបសិស្ស' : 'Student removed.');
      setDeleteTarget(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={lang === 'km' ? 'ស្វែងរកសិស្ស...' : 'Search student name, ID, class...'}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-[#F5F7FA]/60 text-[#163A5F]"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({
              fullName: '',
              fullNameKm: '',
              gender: 'male',
              dateOfBirth: '2010-01-01',
              grade: '10',
              className: '10A',
              phone: '',
              email: '',
              address: '',
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{dict.addStudent}</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.studentId}</th>
                <th className="py-3 px-3 font-medium">{dict.fullName}</th>
                <th className="py-3 px-3 font-medium">{dict.gender}</th>
                <th className="py-3 px-3 font-medium">{dict.grade} / {dict.className}</th>
                <th className="py-3 px-3 font-medium">{dict.phone}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">{dict.noResults}</td>
                </tr>
              ) : (
                paginated.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F7FA]/60">
                    <td className="py-3 px-5 tabular-nums font-medium text-[#163A5F] whitespace-nowrap">{s.studentCode}</td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-[#163A5F]">{lang === 'km' ? s.fullNameKm || s.fullName : s.fullName}</p>
                      <p className="text-[11px] text-slate-500">{s.email}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-600">{dict[s.gender]}</td>
                    <td className="py-3 px-3 text-slate-600 tabular-nums">{s.grade} · {s.className}</td>
                    <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">{s.phone}</td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openHistory(s)} className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-[#EAF3FA]" title={dict.borrowingHistory}>
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(s);
                            setForm({
                              fullName: s.fullName,
                              fullNameKm: s.fullNameKm,
                              gender: s.gender,
                              dateOfBirth: s.dateOfBirth,
                              grade: s.grade,
                              className: s.className,
                              phone: s.phone,
                              email: s.email,
                              address: s.address,
                            });
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#163A5F] hover:bg-slate-100"
                          title={dict.edit}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(s)} className="p-1.5 rounded-lg text-slate-500 hover:text-[#E74C3C] hover:bg-red-50" title={dict.delete}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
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

      <Modal open={modalOpen} title={editing ? dict.editStudent : dict.addStudent} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullName} *</label>
              <input type="text" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullNameKm}</label>
              <input type="text" value={form.fullNameKm} onChange={(e) => setForm({ ...form, fullNameKm: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.gender}</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white">
                <option value="male">{dict.male}</option>
                <option value="female">{dict.female}</option>
                <option value="other">{dict.other}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.dob}</label>
              <input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.grade} *</label>
              <select value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white">
                <option value="7">7</option><option value="8">8</option><option value="9">9</option>
                <option value="10">10</option><option value="11">11</option><option value="12">12</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.className} *</label>
              <input type="text" required value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.phone}</label>
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.email}</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.address}</label>
            <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">{dict.cancel}</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg">{saving ? dict.loading : editing ? dict.save : dict.create}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyTarget)} title={`${dict.borrowingHistory} — ${historyTarget?.fullName || ''}`} onClose={() => setHistoryTarget(null)}>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">{dict.noResults}</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {history.map((h) => (
              <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-[#163A5F] tabular-nums">{h.borrowCode} · {h.borrowDate}</p>
                  <p className="text-slate-500 mt-0.5">{h.items.map((i) => (lang === 'km' ? i.bookTitleKm || i.bookTitle : i.bookTitle)).join(', ')}</p>
                </div>
                <BorrowStatusText status={h.status} lang={lang} />
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={Boolean(deleteTarget)} title={dict.confirmDeleteTitle} message={dict.confirmDeleteText} confirmLabel={dict.delete} cancelLabel={dict.cancel} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} loading={saving} />
    </div>
  );
}

// =====================================================================
// TEACHERS VIEW
// =====================================================================
export function TeachersView({
  lang,
  onNotify,
  onDataChanged,
}: {
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onDataChanged: () => void;
}) {
  const dict = t(lang);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [form, setForm] = useState({ fullName: '', fullNameKm: '', gender: 'male' as Gender, department: 'Mathematics', phone: '', email: '' });
  const [historyTarget, setHistoryTarget] = useState<Teacher | null>(null);
  const [history, setHistory] = useState<Borrowing[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setTeachers(await apiRequest<Teacher[]>('/api/teachers'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load teachers.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = teachers.filter((tc) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      tc.fullName.toLowerCase().includes(q) ||
      tc.fullNameKm.toLowerCase().includes(q) ||
      tc.teacherCode.toLowerCase().includes(q) ||
      tc.department.toLowerCase().includes(q)
    );
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/teachers/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        onNotify('success', lang === 'km' ? 'បានកែប្រែព័ត៌មានគ្រូ' : 'Teacher updated.');
      } else {
        await apiRequest('/api/teachers', { method: 'POST', body: JSON.stringify(form) });
        onNotify('success', lang === 'km' ? 'បានបន្ថែមគ្រូបង្រៀនថ្មី' : 'Teacher added.');
      }
      setModalOpen(false);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/teachers/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', lang === 'km' ? 'បានលុបគ្រូបង្រៀន' : 'Teacher removed.');
      setDeleteTarget(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={lang === 'km' ? 'ស្វែងរកគ្រូបង្រៀន...' : 'Search teacher name, ID, department...'} className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-[#F5F7FA]/60 text-[#163A5F]" />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ fullName: '', fullNameKm: '', gender: 'male', department: 'Mathematics', phone: '', email: '' });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{dict.addTeacher}</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.teacherId}</th>
                <th className="py-3 px-3 font-medium">{dict.fullName}</th>
                <th className="py-3 px-3 font-medium">{dict.department}</th>
                <th className="py-3 px-3 font-medium">{dict.phone}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((tc) => (
                <tr key={tc.id} className="hover:bg-[#F5F7FA]/60">
                  <td className="py-3 px-5 tabular-nums font-medium text-[#163A5F] whitespace-nowrap">{tc.teacherCode}</td>
                  <td className="py-3 px-3">
                    <p className="font-semibold text-[#163A5F]">{lang === 'km' ? tc.fullNameKm || tc.fullName : tc.fullName}</p>
                    <p className="text-[11px] text-slate-500">{tc.email}</p>
                  </td>
                  <td className="py-3 px-3 text-slate-600">{tc.department}</td>
                  <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">{tc.phone}</td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          setHistoryTarget(tc);
                          setHistory(await apiRequest<Borrowing[]>(`/api/teachers/${tc.id}/history`));
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-[#EAF3FA]"
                        title={dict.borrowingHistory}
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(tc);
                          setForm({ fullName: tc.fullName, fullNameKm: tc.fullNameKm, gender: tc.gender, department: tc.department, phone: tc.phone, email: tc.email });
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#163A5F] hover:bg-slate-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(tc)} className="p-1.5 rounded-lg text-slate-500 hover:text-[#E74C3C] hover:bg-red-50">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title={editing ? dict.editTeacher : dict.addTeacher} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullName} *</label>
              <input type="text" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullNameKm}</label>
              <input type="text" value={form.fullNameKm} onChange={(e) => setForm({ ...form, fullNameKm: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.gender}</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white">
                <option value="male">{dict.male}</option>
                <option value="female">{dict.female}</option>
                <option value="other">{dict.other}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.department} *</label>
              <input type="text" required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.phone}</label>
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.email}</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">{dict.cancel}</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg">{saving ? dict.loading : editing ? dict.save : dict.create}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyTarget)} title={`${dict.borrowingHistory} — ${historyTarget?.fullName || ''}`} onClose={() => setHistoryTarget(null)}>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">{dict.noResults}</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {history.map((h) => (
              <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-[#163A5F] tabular-nums">{h.borrowCode} · {h.borrowDate}</p>
                  <p className="text-slate-500 mt-0.5">{h.items.map((i) => (lang === 'km' ? i.bookTitleKm || i.bookTitle : i.bookTitle)).join(', ')}</p>
                </div>
                <BorrowStatusText status={h.status} lang={lang} />
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={Boolean(deleteTarget)} title={dict.confirmDeleteTitle} message={dict.confirmDeleteText} confirmLabel={dict.delete} cancelLabel={dict.cancel} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} loading={saving} />
    </div>
  );
}

// =====================================================================
// CATEGORIES VIEW
// =====================================================================
export function CategoriesView({
  lang,
  onNotify,
  onDataChanged,
}: {
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onDataChanged: () => void;
}) {
  const dict = t(lang);
  const [categories, setCategories] = useState<Category[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState({ nameEn: '', nameKm: '', code: '', description: '' });
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setCategories(await apiRequest<Category[]>('/api/categories'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load categories.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/categories/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        onNotify('success', lang === 'km' ? 'បានកែប្រែប្រភេទសៀវភៅ' : 'Category updated.');
      } else {
        await apiRequest('/api/categories', { method: 'POST', body: JSON.stringify(form) });
        onNotify('success', lang === 'km' ? 'បានបន្ថែមប្រភេទថ្មី' : 'Category added.');
      }
      setModalOpen(false);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/categories/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', lang === 'km' ? 'បានលុបប្រភេទសៀវភៅ' : 'Category deleted.');
      setDeleteTarget(null);
      await load();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ nameEn: '', nameKm: '', code: '', description: '' });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
        >
          <Plus className="w-4 h-4" />
          <span>{dict.addCategory}</span>
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => (
          <div key={cat.id} className="bg-white rounded-xl border border-slate-200/80 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium text-[#2563EB] tabular-nums">{cat.code}</p>
                  <h4 className="text-sm font-semibold text-[#163A5F] mt-0.5">{lang === 'km' ? cat.nameKm : cat.nameEn}</h4>
                  <p className="text-xs text-slate-400">{lang === 'km' ? cat.nameEn : cat.nameKm}</p>
                </div>
                <span className="text-sm font-semibold text-[#163A5F] tabular-nums">
                  {cat.bookCount || 0} {dict.totalTitles.toLowerCase()}
                </span>
              </div>
              {cat.description && <p className="text-xs text-slate-500 mt-3 leading-relaxed">{cat.description}</p>}
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setEditing(cat);
                  setForm({ nameEn: cat.nameEn, nameKm: cat.nameKm, code: cat.code, description: cat.description || '' });
                  setModalOpen(true);
                }}
                className="text-xs font-medium text-slate-600 hover:text-[#163A5F] px-2 py-1"
              >
                {dict.edit}
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(cat)}
                className="text-xs font-medium text-[#E74C3C] hover:underline px-2 py-1"
              >
                {dict.delete}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} title={editing ? dict.editCategory : dict.addCategory} onClose={() => setModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.title} *</label>
            <input type="text" required value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.titleKm}</label>
            <input type="text" value={form.nameKm} onChange={(e) => setForm({ ...form, nameKm: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">Code *</label>
            <input type="text" required maxLength={16} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="MATH" className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 uppercase tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.description}</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">{dict.cancel}</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg">{saving ? dict.loading : editing ? dict.save : dict.create}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleteTarget)} title={dict.confirmDeleteTitle} message={dict.confirmDeleteText} confirmLabel={dict.delete} cancelLabel={dict.cancel} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} loading={saving} />
    </div>
  );
}
