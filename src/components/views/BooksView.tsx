import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Eye,
  Upload,
  BookOpen,
} from 'lucide-react';
import type { Book, Category, Language, SafeUser } from '../../types/library';
import { apiRequest, uploadImageFile } from '../../lib/api';
import { t } from '../../lib/i18n';
import { BookCover } from '../SchoolCrest';
import { BookStatusText, ConfirmDialog, Modal, Pagination } from '../UIPrimitives';

const EMPTY_FORM = {
  title: '',
  titleKm: '',
  author: '',
  categoryId: 1,
  isbn: '',
  publisher: '',
  publicationYear: new Date().getFullYear(),
  shelfLocation: 'A-101',
  totalQuantity: 5,
  description: '',
  coverImage: '',
};

export function BooksView({
  user,
  lang,
  globalQuery,
  onNotify,
  onDataChanged,
}: {
  user: SafeUser;
  lang: Language;
  globalQuery: string;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onDataChanged: () => void;
}) {
  const dict = t(lang);
  const isStaff = user.role === 'admin' || user.role === 'librarian';

  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [viewing, setViewing] = useState<Book | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);
  const [requesting, setRequesting] = useState(false);

  const effectiveSearch = search || globalQuery;

  const loadData = async () => {
    setLoading(true);
    try {
      const [bks, cats] = await Promise.all([
        apiRequest<Book[]>('/api/books'),
        apiRequest<Category[]>('/api/categories'),
      ]);
      setBooks(bks);
      setCategories(cats);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load books.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter && b.categoryId !== categoryFilter) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.titleKm.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.bookCode.toLowerCase().includes(q) ||
        b.shelfLocation.toLowerCase().includes(q)
      );
    });
  }, [books, categoryFilter, statusFilter, effectiveSearch]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const catName = (id: number) => {
    const c = categories.find((x) => x.id === id);
    if (!c) return '-';
    return lang === 'km' ? c.nameKm : c.nameEn;
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, categoryId: categories[0]?.id || 1 });
    setModalOpen(true);
  };

  const openEdit = (bk: Book) => {
    setEditing(bk);
    setForm({
      title: bk.title,
      titleKm: bk.titleKm,
      author: bk.author,
      categoryId: bk.categoryId,
      isbn: bk.isbn,
      publisher: bk.publisher,
      publicationYear: bk.publicationYear,
      shelfLocation: bk.shelfLocation,
      totalQuantity: bk.totalQuantity,
      description: bk.description,
      coverImage: bk.coverImage,
    });
    setModalOpen(true);
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setForm((prev) => ({ ...prev, coverImage: url }));
      onNotify('success', lang === 'km' ? 'បានផ្ទុកគម្របសៀវភៅជោគជ័យ' : 'Cover image uploaded.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/books/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onNotify('success', lang === 'km' ? 'បានកែប្រែសៀវភៅជោគជ័យ' : 'Book updated successfully.');
      } else {
        await apiRequest('/api/books', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onNotify('success', lang === 'km' ? 'បានបន្ថែមសៀវភៅថ្មី' : 'Book added successfully.');
      }
      setModalOpen(false);
      await loadData();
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
      await apiRequest(`/api/books/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', lang === 'km' ? 'បានលុបសៀវភៅជោគជ័យ' : 'Book deleted.');
      setDeleteTarget(null);
      await loadData();
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickBorrowRequest = async (book: Book) => {
    setRequesting(true);
    try {
      await apiRequest('/api/borrowings', {
        method: 'POST',
        body: JSON.stringify({
          items: [{ bookId: book.id, quantity: 1 }],
          notes: 'Requested via library catalog',
        }),
      });
      onNotify(
        'success',
        lang === 'km' ? 'បានផ្ញើសំណើខ្ចីសៀវភៅជោគជ័យ' : 'Borrowing request submitted for librarian approval.'
      );
      setViewing(null);
      onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={lang === 'km' ? 'ស្វែងរកចំណងជើង អ្នកនិពន្ធ ISBN...' : 'Search title, author, ISBN, shelf...'}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-[#F5F7FA]/60 text-[#163A5F] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(Number(e.target.value));
              setPage(1);
            }}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-[#163A5F] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value={0}>{dict.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'km' ? c.nameKm : c.nameEn}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-[#163A5F] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value="all">{dict.allStatuses}</option>
            <option value="available">{dict.bookStatuses.available}</option>
            <option value="low_stock">{dict.bookStatuses.low_stock}</option>
            <option value="out_of_stock">{dict.bookStatuses.out_of_stock}</option>
          </select>
        </div>

        {isStaff && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{dict.addBook}</span>
          </button>
        )}
      </div>

      {/* Catalog Table / Member Grid */}
      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">{dict.loading}</div>
        ) : paginated.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">{dict.noResults}</div>
        ) : isStaff ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                  <th className="py-3 px-5 font-medium">{dict.navBooks}</th>
                  <th className="py-3 px-3 font-medium">{dict.bookCode}</th>
                  <th className="py-3 px-3 font-medium">{dict.category}</th>
                  <th className="py-3 px-3 font-medium">{dict.shelf}</th>
                  <th className="py-3 px-3 font-medium text-right">{dict.available}</th>
                  <th className="py-3 px-3 font-medium">{dict.status}</th>
                  <th className="py-3 px-5 font-medium text-right">{dict.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((bk) => (
                  <tr key={bk.id} className="hover:bg-[#F5F7FA]/60 transition-colors">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3 min-w-[240px]">
                        <BookCover book={bk} lang={lang} className="w-9 h-12" compact />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#163A5F] truncate max-w-[260px]">
                            {lang === 'km' ? bk.titleKm || bk.title : bk.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {bk.author} · {bk.publicationYear}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 tabular-nums text-slate-600 whitespace-nowrap">{bk.bookCode}</td>
                    <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{catName(bk.categoryId)}</td>
                    <td className="py-3 px-3 tabular-nums text-slate-600 whitespace-nowrap">{bk.shelfLocation}</td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#163A5F] font-medium whitespace-nowrap">
                      {bk.availableQuantity} / {bk.totalQuantity}
                    </td>
                    <td className="py-3 px-3">
                      <BookStatusText status={bk.status} lang={lang} />
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(bk)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-[#EAF3FA]"
                          title={dict.view}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(bk)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#163A5F] hover:bg-slate-100"
                          title={dict.edit}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(bk)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#E74C3C] hover:bg-red-50"
                          title={dict.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {paginated.map((bk) => (
              <div
                key={bk.id}
                className="flex flex-col rounded-xl border border-slate-200/80 overflow-hidden bg-white hover:border-[#2563EB]/40 transition-colors"
              >
                <div className="p-4 bg-[#F5F7FA] flex justify-center">
                  <BookCover book={bk} lang={lang} className="w-28 h-40 shadow-sm" />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <p className="text-[11px] text-slate-500">{catName(bk.categoryId)}</p>
                  <h4 className="text-sm font-semibold text-[#163A5F] mt-1 line-clamp-2">
                    {lang === 'km' ? bk.titleKm || bk.title : bk.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 truncate">{bk.author}</p>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="tabular-nums text-slate-500">
                      {bk.availableQuantity}/{bk.totalQuantity}
                    </span>
                    <BookStatusText status={bk.status} lang={lang} />
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setViewing(bk)}
                      className="flex-1 py-1.5 px-2.5 text-xs font-medium rounded-lg border border-slate-200 text-[#163A5F] hover:bg-slate-50"
                    >
                      {dict.view}
                    </button>
                    <button
                      type="button"
                      disabled={bk.availableQuantity <= 0 || requesting}
                      onClick={() => handleQuickBorrowRequest(bk)}
                      className="flex-1 py-1.5 px-2.5 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                    >
                      {lang === 'km' ? 'ខ្ចី' : 'Borrow'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="px-5 pb-4">
          <Pagination page={page} totalPages={totalPages} onChange={setPage} lang={lang} />
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? dict.editBook : dict.addBook}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.title} *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.titleKm}</label>
              <input
                type="text"
                value={form.titleKm}
                onChange={(e) => setForm({ ...form, titleKm: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.author} *</label>
              <input
                type="text"
                required
                value={form.author}
                onChange={(e) => setForm({ ...form, author: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.category} *</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'km' ? c.nameKm : c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.isbn}</label>
              <input
                type="text"
                value={form.isbn}
                onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.publisher}</label>
              <input
                type="text"
                value={form.publisher}
                onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.year}</label>
              <input
                type="number"
                min={1900}
                max={2030}
                value={form.publicationYear}
                onChange={(e) => setForm({ ...form, publicationYear: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.quantity} *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={999}
                  value={form.totalQuantity}
                  onChange={(e) => setForm({ ...form, totalQuantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.shelf}</label>
                <input
                  type="text"
                  value={form.shelfLocation}
                  onChange={(e) => setForm({ ...form, shelfLocation: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.description}</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="flex items-center gap-4 pt-1">
            <BookCover book={form} lang={lang} className="w-14 h-20" compact />
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1.5">{dict.coverImage}</label>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-[#EAF3FA] text-[#163A5F] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>{uploading ? dict.loading : dict.uploadImage}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadCover} className="hidden" />
              </label>
              <p className="text-[11px] text-slate-400 mt-1">PNG, JPG, WebP (max 2MB)</p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg disabled:opacity-60"
            >
              {saving ? dict.loading : editing ? dict.save : dict.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Book Details Modal */}
      <Modal
        open={Boolean(viewing)}
        title={viewing ? (lang === 'km' ? viewing.titleKm || viewing.title : viewing.title) : ''}
        onClose={() => setViewing(null)}
        maxWidth="max-w-lg"
      >
        {viewing && (
          <div className="space-y-5">
            <div className="flex gap-5">
              <BookCover book={viewing} lang={lang} className="w-28 h-40 shadow-sm" />
              <div className="space-y-1.5 text-xs flex-1">
                <p className="text-slate-500">{catName(viewing.categoryId)} · {viewing.publicationYear}</p>
                <p className="text-sm font-semibold text-[#163A5F]">{viewing.title}</p>
                {viewing.titleKm && <p className="text-xs text-slate-600">{viewing.titleKm}</p>}
                <p className="text-slate-600">{dict.author}: <span className="font-medium text-[#163A5F]">{viewing.author}</span></p>
                <p className="text-slate-600 tabular-nums">{dict.bookCode}: {viewing.bookCode}</p>
                <p className="text-slate-600 tabular-nums">{dict.isbn}: {viewing.isbn || '-'}</p>
                <p className="text-slate-600">{dict.shelf}: <span className="tabular-nums font-medium">{viewing.shelfLocation}</span></p>
                <p className="text-slate-600 tabular-nums">
                  {dict.available}: <span className="font-semibold text-[#163A5F]">{viewing.availableQuantity} / {viewing.totalQuantity}</span> · <BookStatusText status={viewing.status} lang={lang} />
                </p>
              </div>
            </div>
            {viewing.description && (
              <p className="text-xs text-slate-600 leading-relaxed pt-3 border-t border-slate-100">
                {viewing.description}
              </p>
            )}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              {!isStaff && (
                <button
                  type="button"
                  disabled={viewing.availableQuantity <= 0 || requesting}
                  onClick={() => handleQuickBorrowRequest(viewing)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{dict.requestBorrow}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                {dict.close}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={dict.confirmDeleteTitle}
        message={dict.confirmDeleteText}
        confirmLabel={dict.delete}
        cancelLabel={dict.cancel}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={saving}
      />
    </div>
  );
}
