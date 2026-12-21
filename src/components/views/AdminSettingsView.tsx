import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Copy,
  Database,
  Download,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  AppNotification,
  Language,
  LibrarySettings,
  SafeUser,
  UserRole,
} from '../../types/library';
import { apiRequest } from '../../lib/api';
import { t } from '../../lib/i18n';
import { ConfirmDialog, Modal } from '../UIPrimitives';

// =====================================================================
// NOTIFICATIONS VIEW
// =====================================================================
export function NotificationsView({
  lang,
  onNotify,
  onDataChanged,
}: {
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onDataChanged: () => void;
}) {
  const dict = t(lang);
  const [items, setItems] = useState<AppNotification[]>([]);

  const load = async () => {
    try {
      setItems(await apiRequest<AppNotification[]>('/api/notifications'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load notifications.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
    await load();
    onDataChanged();
  };

  const markAll = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    onNotify('success', lang === 'km' ? 'បានសម្គាល់ថាអានរួចទាំងអស់' : 'All notifications marked as read.');
    await load();
    onDataChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={markAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-[#163A5F] hover:bg-[#EAF3FA]"
        >
          <CheckCheck className="w-4 h-4 text-[#2563EB]" />
          <span>{dict.markAllRead}</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 divide-y divide-slate-100">
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">{dict.noResults}</div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.isRead && markRead(n.id)}
              className={`p-5 flex items-start gap-4 transition-colors ${
                n.isRead ? 'bg-white' : 'bg-[#EAF3FA]/45 cursor-pointer hover:bg-[#EAF3FA]/70'
              }`}
            >
              <div className={`p-2 rounded-lg shrink-0 ${n.type === 'overdue' ? 'bg-red-50 text-[#E74C3C]' : n.type === 'book_returned' || n.type === 'request_approved' ? 'bg-emerald-50 text-[#22A06B]' : 'bg-[#EAF3FA] text-[#2563EB]'}`}>
                <Bell className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-[#163A5F]">
                    {lang === 'km' ? n.titleKm : n.titleEn}
                  </p>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">{n.createdAt}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {lang === 'km' ? n.messageKm : n.messageEn}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// =====================================================================
// USERS VIEW (ADMIN ONLY)
// =====================================================================
export function UsersView({
  currentUser,
  lang,
  onNotify,
}: {
  currentUser: SafeUser;
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const dict = t(lang);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SafeUser | null>(null);
  const [form, setForm] = useState({
    username: '',
    fullName: '',
    fullNameKm: '',
    email: '',
    phone: '',
    role: 'student' as UserRole,
    password: '',
    status: 'active' as 'active' | 'inactive',
  });
  const [deleteTarget, setDeleteTarget] = useState<SafeUser | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setUsers(await apiRequest<SafeUser[]>('/api/users'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load users.');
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
        await apiRequest(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: form.fullName,
            fullNameKm: form.fullNameKm,
            phone: form.phone,
            role: form.role,
            status: form.status,
            newPassword: form.password || undefined,
          }),
        });
        onNotify('success', lang === 'km' ? 'បានកែប្រែគណនីអ្នកប្រើ' : 'User updated.');
      } else {
        await apiRequest('/api/users', { method: 'POST', body: JSON.stringify(form) });
        onNotify('success', lang === 'km' ? 'បានបង្កើតគណនីថ្មី' : 'User created.');
      }
      setModalOpen(false);
      await load();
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
      await apiRequest(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', lang === 'km' ? 'បានលុបគណនី' : 'User deleted.');
      setDeleteTarget(null);
      await load();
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
            setForm({ username: '', fullName: '', fullNameKm: '', email: '', phone: '', role: 'librarian', password: '', status: 'active' });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
        >
          <Plus className="w-4 h-4" />
          <span>{dict.addUser}</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
              <th className="py-3 px-5 font-medium">{dict.username}</th>
              <th className="py-3 px-3 font-medium">{dict.fullName}</th>
              <th className="py-3 px-3 font-medium">{dict.email}</th>
              <th className="py-3 px-3 font-medium">{dict.role}</th>
              <th className="py-3 px-3 font-medium">{dict.status}</th>
              <th className="py-3 px-5 font-medium text-right">{dict.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[#F5F7FA]/60">
                <td className="py-3 px-5 font-medium text-[#163A5F]">{u.username}</td>
                <td className="py-3 px-3 text-slate-700">{lang === 'km' ? u.fullNameKm || u.fullName : u.fullName}</td>
                <td className="py-3 px-3 text-slate-500">{u.email}</td>
                <td className="py-3 px-3 font-medium text-[#2563EB]">{dict.roles[u.role]}</td>
                <td className="py-3 px-3">
                  <span className={`font-medium ${u.status === 'active' ? 'text-[#22A06B]' : 'text-slate-400'}`}>
                    {u.status === 'active' ? dict.active : dict.inactive}
                  </span>
                </td>
                <td className="py-3 px-5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(u);
                      setForm({ username: u.username, fullName: u.fullName, fullNameKm: u.fullNameKm || '', email: u.email, phone: u.phone || '', role: u.role, password: '', status: u.status });
                      setModalOpen(true);
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#163A5F] hover:bg-slate-100 mr-1"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {u.id !== currentUser.id && (
                    <button type="button" onClick={() => setDeleteTarget(u)} className="p-1.5 rounded-lg text-slate-500 hover:text-[#E74C3C] hover:bg-red-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} title={editing ? dict.edit : dict.addUser} onClose={() => setModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-3.5">
          {!editing && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.username} *</label>
                <input type="text" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.email} *</label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullName} *</label>
            <input type="text" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullNameKm}</label>
            <input type="text" value={form.fullNameKm} onChange={(e) => setForm({ ...form, fullNameKm: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.role}</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white">
                <option value="admin">{dict.roles.admin}</option>
                <option value="librarian">{dict.roles.librarian}</option>
                <option value="teacher">{dict.roles.teacher}</option>
                <option value="student">{dict.roles.student}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.status}</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white">
                <option value="active">{dict.active}</option>
                <option value="inactive">{dict.inactive}</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{editing ? dict.resetPasswordOpt : `${dict.password} *`}</label>
            <input type="password" required={!editing} minLength={editing && !form.password ? 0 : 6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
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

// =====================================================================
// PROFILE & SETTINGS & SQL EXPORT VIEW
// =====================================================================
export function SettingsProfileView({
  user,
  lang,
  mode,
  onUserUpdated,
  onNotify,
}: {
  user: SafeUser;
  lang: Language;
  mode: 'profile' | 'settings';
  onUserUpdated: (u: SafeUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const dict = t(lang);
  const [profile, setProfile] = useState({ fullName: user.fullName, fullNameKm: user.fullNameKm || '', phone: user.phone || '' });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [settings, setSettings] = useState<LibrarySettings | null>(null);
  const [sqlContent, setSqlContent] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (mode === 'settings' && user.role === 'admin') {
      apiRequest<LibrarySettings>('/api/settings').then(setSettings).catch(() => {});
      apiRequest<{ content: string }>('/api/database/sql').then((r) => setSqlContent(r.content)).catch(() => {});
    }
  }, [mode, user.role]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: SafeUser }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
      onUserUpdated(res.user);
      onNotify('success', lang === 'km' ? 'បានរក្សាទុកព័ត៌មានគណនី' : 'Profile updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirm) {
      onNotify('error', 'New passwords do not match.');
      return;
    }
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' });
      onNotify('success', lang === 'km' ? 'បានប្ដូរពាក្យសម្ងាត់ជោគជ័យ' : 'Password updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      await apiRequest('/api/settings', { method: 'PUT', body: JSON.stringify(settings) });
      onNotify('success', lang === 'km' ? 'បានរក្សាទុកការកំណត់' : 'School settings saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const downloadSqlFile = () => {
    const blob = new Blob([sqlContent], { type: 'application/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'khnar_library.sql';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (mode === 'profile') {
    return (
      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="bg-white rounded-xl border border-slate-200/80 p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#163A5F]">{dict.accountSettings}</h3>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.username}</label>
            <input type="text" disabled value={user.username} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullName}</label>
            <input type="text" required value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.fullNameKm}</label>
            <input type="text" value={profile.fullNameKm} onChange={(e) => setProfile({ ...profile, fullNameKm: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.phone}</label>
            <input type="text" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8]">{dict.save}</button>
        </form>

        <form onSubmit={handlePasswordChange} className="bg-white rounded-xl border border-slate-200/80 p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#163A5F]">{dict.changePassword}</h3>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.currentPassword}</label>
            <input type="password" required value={passwords.currentPassword} onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.newPassword}</label>
            <input type="password" required minLength={6} value={passwords.newPassword} onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#163A5F] mb-1">{dict.confirmPassword}</label>
            <input type="password" required minLength={6} value={passwords.confirm} onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg bg-[#163A5F] text-white hover:bg-[#0F2B47]">{dict.changePassword}</button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {settings && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-xl border border-slate-200/80 p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#163A5F]">{dict.schoolSettings}</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">School Name (EN)</label>
              <input type="text" value={settings.schoolNameEn} onChange={(e) => setSettings({ ...settings, schoolNameEn: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">School Name (KM)</label>
              <input type="text" value={settings.schoolNameKm} onChange={(e) => setSettings({ ...settings, schoolNameKm: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">Academic Year</label>
              <input type="text" value={settings.academicYear} onChange={(e) => setSettings({ ...settings, academicYear: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">Student Loan Days</label>
              <input type="number" value={settings.defaultLoanDaysStudent} onChange={(e) => setSettings({ ...settings, defaultLoanDaysStudent: Number(e.target.value) })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">Teacher Loan Days</label>
              <input type="number" value={settings.defaultLoanDaysTeacher} onChange={(e) => setSettings({ ...settings, defaultLoanDaysTeacher: Number(e.target.value) })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1">School Phone</label>
              <input type="text" value={settings.schoolPhone} onChange={(e) => setSettings({ ...settings, schoolPhone: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200" />
            </div>
          </div>
          <div className="pt-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8]">{dict.save}</button>
          </div>
        </form>
      )}

      {/* MySQL Schema Export & XAMPP Guide */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#163A5F]" />
            <div>
              <h3 className="text-sm font-semibold text-[#163A5F]">{dict.databaseExport}</h3>
              <p className="text-xs text-slate-500">
                Complete MySQL 8+ schema with all 10 normalized tables, foreign keys, and UTF-8 Khmer collation.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(sqlContent);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-[#163A5F] hover:bg-slate-50"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? dict.copied : dict.copySql}</span>
            </button>
            <button
              type="button"
              onClick={downloadSqlFile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#163A5F] text-white hover:bg-[#0F2B47]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{dict.downloadSql}</span>
            </button>
          </div>
        </div>
        <pre className="p-4 rounded-lg bg-[#0F2B47] text-[#EAF3FA] text-[11px] overflow-x-auto max-h-80 leading-relaxed font-mono">
          {sqlContent || 'Loading khnar_library.sql...'}
        </pre>
      </div>
    </div>
  );
}
