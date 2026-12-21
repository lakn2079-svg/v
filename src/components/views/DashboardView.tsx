import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  BookOpen,
  Plus,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { DashboardData, Language, SafeUser } from '../../types/library';
import { apiRequest } from '../../lib/api';
import { t } from '../../lib/i18n';
import { BookCover } from '../SchoolCrest';
import { BorrowStatusText } from '../UIPrimitives';

export function DashboardView({
  user,
  lang,
  onNavigate,
  onNotify,
  refreshKey,
}: {
  user: SafeUser;
  lang: Language;
  onNavigate: (view: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  refreshKey: number;
}) {
  const dict = t(lang);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const isStaff = user.role === 'admin' || user.role === 'librarian';

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<DashboardData>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) onNotify('error', err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  const staffMetrics = [
    { label: dict.totalBooks, value: data.stats.totalBooks, sub: `${data.stats.totalTitles} ${dict.totalTitles}`, accent: 'text-[#163A5F]' },
    { label: dict.availableBooks, value: data.stats.availableBooks, sub: lang === 'km' ? 'នៅលើធ្នើរ' : 'Ready to loan', accent: 'text-[#22A06B]' },
    { label: dict.borrowedBooks, value: data.stats.borrowedBooks, sub: `${data.stats.pendingRequests} ${dict.pendingRequests.toLowerCase()}`, accent: 'text-[#2563EB]' },
    { label: dict.overdueBooks, value: data.stats.overdueBooks, sub: `${data.stats.totalStudents} ${dict.navStudents} · ${data.stats.totalTeachers} ${dict.navTeachers}`, accent: data.stats.overdueBooks > 0 ? 'text-[#E74C3C]' : 'text-[#163A5F]' },
  ];

  const memberMetrics = [
    { label: dict.availableBooks, value: data.stats.availableBooks, sub: `${data.stats.totalTitles} ${dict.totalTitles}`, accent: 'text-[#22A06B]' },
    { label: dict.myActiveLoans, value: data.stats.myActiveLoans || 0, sub: lang === 'km' ? 'កំពុងខ្ចី' : 'Currently borrowed', accent: 'text-[#2563EB]' },
    { label: dict.myPendingRequests, value: data.stats.myPendingRequests || 0, sub: lang === 'km' ? 'រង់ចាំអនុម័ត' : 'Awaiting approval', accent: 'text-amber-700' },
    { label: dict.myReturnedCount, value: data.stats.myReturnedCount || 0, sub: `${data.stats.myOverdueCount || 0} ${dict.overdueBooks.toLowerCase()}`, accent: (data.stats.myOverdueCount || 0) > 0 ? 'text-[#E74C3C]' : 'text-[#163A5F]' },
  ];

  const metrics = isStaff ? staffMetrics : memberMetrics;

  const chartData = data.monthlyBorrowings.map((m) => ({
    name: lang === 'km' ? m.monthKm : m.month,
    [dict.borrowedBooks]: m.borrowed,
    [lang === 'km' ? 'បានសង' : 'Returned']: m.returned,
  }));

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#163A5F]">
            {lang === 'km' ? `សួស្ដី, ${user.fullNameKm || user.fullName}` : `Welcome, ${user.fullName}`}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {dict.roles[user.role]} · {dict.schoolName} ({lang === 'km' ? 'ឆ្នាំសិក្សា ២០២៦–២០២៧' : 'Academic Year 2026–2027'})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {isStaff ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('books')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-[#163A5F] hover:bg-[#EAF3FA] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{dict.addBook}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('borrowings')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{dict.newBorrowing}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('books')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{dict.requestBorrow}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((item) => (
          <div
            key={item.label}
            className="bg-white rounded-xl border border-slate-200/80 p-5"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className={`text-2xl font-semibold tabular-nums mt-2 ${item.accent}`}>
              {item.value}
            </p>
            <p className="text-xs text-slate-400 mt-1 tabular-nums">{item.sub}</p>
          </div>
        ))}
      </div>

      {/* Main Analytics + Secondary Column */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Monthly Chart */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-semibold text-[#163A5F]">{dict.monthlyChartTitle}</h3>
            {isStaff && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
              >
                <span>{dict.navReports}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 6px 18px rgba(15,43,71,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey={dict.borrowedBooks} fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey={lang === 'km' ? 'បានសង' : 'Returned'} fill="#22A06B" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Popular Books */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[#163A5F]">{dict.popularBooks}</h3>
            <button
              type="button"
              onClick={() => onNavigate('books')}
              className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              {dict.all}
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {data.popularBooks.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => onNavigate('books')}
                className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-[#F5F7FA] rounded-lg px-1.5 -mx-1.5 transition-colors"
              >
                <BookCover book={book} lang={lang} className="w-10 h-14" compact />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#163A5F] truncate">
                    {lang === 'km' ? book.titleKm || book.title : book.title}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{book.author}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {book.availableQuantity}/{book.totalQuantity} {dict.available.toLowerCase()} · {book.borrowCount || 0} {dict.borrows}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Borrowings & Activity/Alerts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#163A5F]">{dict.recentBorrowings}</h3>
            <button
              type="button"
              onClick={() => onNavigate('borrowings')}
              className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              {dict.view}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                  <th className="py-3 px-6 font-medium">{dict.borrowCode}</th>
                  <th className="py-3 px-4 font-medium">{dict.borrower}</th>
                  <th className="py-3 px-4 font-medium">{dict.navBooks}</th>
                  <th className="py-3 px-4 font-medium">{dict.dueDate}</th>
                  <th className="py-3 px-6 font-medium text-right">{dict.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentBorrowings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      {dict.noResults}
                    </td>
                  </tr>
                ) : (
                  data.recentBorrowings.map((brw) => (
                    <tr key={brw.id} className="hover:bg-[#F5F7FA]/60 transition-colors">
                      <td className="py-3 px-6 font-medium text-[#163A5F] tabular-nums whitespace-nowrap">
                        {brw.borrowCode}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {lang === 'km' ? brw.borrowerNameKm || brw.borrowerName : brw.borrowerName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-[200px] truncate">
                        {brw.items
                          .map((i) => (lang === 'km' ? i.bookTitleKm || i.bookTitle : i.bookTitle))
                          .join(', ')}
                      </td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                        {brw.dueDate}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <BorrowStatusText status={brw.status} lang={lang} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Overdue & Recent Activity */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[#163A5F]">{dict.recentActivity}</h3>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              {dict.all}
            </button>
          </div>
          <div className="space-y-3.5">
            {data.recentActivities.map((act) => (
              <div key={act.id} className="flex items-start gap-2.5 text-xs">
                {act.type === 'overdue' ? (
                  <AlertCircle className="w-4 h-4 text-[#E74C3C] shrink-0 mt-0.5" />
                ) : act.type === 'book_returned' || act.type === 'request_approved' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#22A06B] shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-slate-700 leading-relaxed">
                    {lang === 'km' ? act.textKm : act.textEn}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{act.date}</p>
                </div>
              </div>
            ))}
          </div>

          {data.overdueList.length > 0 && isStaff && (
            <div className="mt-5 pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-[#E74C3C] mb-2">{dict.overdueAlerts}</p>
              <div className="space-y-2">
                {data.overdueList.slice(0, 2).map((ov) => (
                  <button
                    key={ov.id}
                    type="button"
                    onClick={() => onNavigate('returns')}
                    className="w-full text-left text-xs text-slate-600 hover:text-[#163A5F] flex items-center justify-between gap-2 py-1"
                  >
                    <span className="truncate">
                      {lang === 'km' ? ov.borrowerNameKm || ov.borrowerName : ov.borrowerName}
                    </span>
                    <span className="text-[#E74C3C] font-medium tabular-nums shrink-0">
                      {ov.overdueDays} {dict.daysLate}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
