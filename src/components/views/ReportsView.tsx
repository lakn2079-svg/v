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
import { Download, Printer } from 'lucide-react';
import type { Language, ReportsData } from '../../types/library';
import { apiRequest } from '../../lib/api';
import { downloadCsv, t } from '../../lib/i18n';
import { BorrowStatusText } from '../UIPrimitives';

type ReportTab = 'overview' | 'books' | 'borrowings' | 'returns' | 'overdue' | 'students' | 'teachers';

export function ReportsView({
  lang,
  onNotify,
}: {
  lang: Language;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const dict = t(lang);
  const [data, setData] = useState<ReportsData | null>(null);
  const [tab, setTab] = useState<ReportTab>('overview');

  useEffect(() => {
    apiRequest<ReportsData>('/api/reports')
      .then(setData)
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Failed to load reports.'));
  }, []);

  if (!data) {
    return <div className="p-10 text-center text-sm text-slate-400">{dict.loading}</div>;
  }

  const handleExport = () => {
    if (tab === 'books' || tab === 'overview') {
      downloadCsv(
        'khnar_library_books_report.csv',
        ['Book Code', 'ISBN', 'Title', 'Khmer Title', 'Author', 'Shelf', 'Total', 'Available'],
        data.books.map((b) => [b.bookCode, b.isbn, b.title, b.titleKm, b.author, b.shelfLocation, b.totalQuantity, b.availableQuantity])
      );
    } else if (tab === 'borrowings') {
      downloadCsv(
        'khnar_library_borrowings_report.csv',
        ['Loan Code', 'Borrower', 'Type', 'Borrow Date', 'Due Date', 'Status', 'Overdue Days'],
        data.borrowings.map((b) => [b.borrowCode, b.borrowerName || '', b.borrowerType, b.borrowDate, b.dueDate, b.status, b.overdueDays || 0])
      );
    } else if (tab === 'returns') {
      downloadCsv(
        'khnar_library_returns_report.csv',
        ['Loan Code', 'Borrower', 'Return Date', 'Overdue Days', 'Condition', 'Processed By'],
        data.returnRecords.map((r) => [r.borrowCode || '', r.borrowerName || '', r.returnDate, r.overdueDays, r.conditionNote, r.processedByName || ''])
      );
    } else if (tab === 'overdue') {
      downloadCsv(
        'khnar_library_overdue_report.csv',
        ['Loan Code', 'Borrower', 'Due Date', 'Overdue Days'],
        data.overdueRecords.map((b) => [b.borrowCode, b.borrowerName || '', b.dueDate, b.overdueDays || 0])
      );
    } else if (tab === 'students') {
      downloadCsv(
        'khnar_library_student_activity.csv',
        ['Student ID', 'Name', 'Grade', 'Class', 'Total Loans', 'Active Loans', 'Overdue'],
        data.studentActivity.map((s) => [s.code, s.fullName, s.grade, s.className, s.totalLoans, s.activeLoans, s.overdueLoans])
      );
    } else {
      downloadCsv(
        'khnar_library_teacher_activity.csv',
        ['Teacher ID', 'Name', 'Department', 'Total Loans', 'Active Loans', 'Overdue'],
        data.teacherActivity.map((tc) => [tc.code, tc.fullName, tc.department, tc.totalLoans, tc.activeLoans, tc.overdueLoans])
      );
    }
    onNotify('success', lang === 'km' ? 'បាននាំចេញរបាយការណ៍ CSV រួចរាល់' : 'Excel-compatible CSV exported.');
  };

  const tabs: ReportTab[] = ['overview', 'books', 'borrowings', 'returns', 'overdue', 'students', 'teachers'];

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F5F7FA] rounded-lg">
          {tabs.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === k ? 'bg-white text-[#163A5F] shadow-sm' : 'text-slate-500 hover:text-[#163A5F]'
              }`}
            >
              {dict.reports[k]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-[#163A5F] hover:bg-[#EAF3FA] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#22A06B]" />
            <span>{dict.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#163A5F] text-white hover:bg-[#0F2B47] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{dict.printPdf}</span>
          </button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block mb-4 pb-3 border-b border-slate-300">
        <h2 className="text-lg font-bold text-[#163A5F]">{dict.schoolName} — {dict.libraryName}</h2>
        <p className="text-xs text-slate-500">{dict.reports[tab]} · {new Date().toISOString().slice(0, 10)}</p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: dict.totalTitles, value: data.summary.totalTitles, color: 'text-[#163A5F]' },
          { label: dict.totalBooks, value: data.summary.totalCopies, color: 'text-[#2563EB]' },
          { label: dict.reports.returns, value: data.summary.returnedCount, color: 'text-[#22A06B]' },
          { label: dict.overdueBooks, value: data.summary.overdueCount, color: 'text-[#E74C3C]' },
        ].map((m) => (
          <div key={m.label} className="bg-white rounded-xl border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">{m.label}</p>
            <p className={`text-2xl font-semibold tabular-nums mt-1 ${m.color}`}>{m.value}</p>
          </div>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/80 p-6">
            <h3 className="text-sm font-semibold text-[#163A5F] mb-4">{dict.monthlyChartTitle}</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyStats.map((m) => ({ name: lang === 'km' ? m.monthKm : m.month, Borrowed: m.borrowed, Returned: m.returned, Overdue: m.overdue }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="Borrowed" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Returned" fill="#22A06B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Overdue" fill="#E74C3C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-[#163A5F]">{dict.navCategories}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                    <th className="py-2.5 px-5 font-medium">{dict.category}</th>
                    <th className="py-2.5 px-3 font-medium text-right">{dict.totalTitles}</th>
                    <th className="py-2.5 px-5 font-medium text-right">{dict.totalBooks}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.categoryBreakdown.map((c) => (
                    <tr key={c.categoryId}>
                      <td className="py-2.5 px-5 text-[#163A5F] font-medium">{lang === 'km' ? c.nameKm : c.nameEn}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">{c.titles}</td>
                      <td className="py-2.5 px-5 text-right tabular-nums font-medium text-[#163A5F]">{c.totalCopies}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'books' && (
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.bookCode}</th>
                <th className="py-3 px-3 font-medium">{dict.title}</th>
                <th className="py-3 px-3 font-medium">{dict.author}</th>
                <th className="py-3 px-3 font-medium">{dict.shelf}</th>
                <th className="py-3 px-3 font-medium text-right">{dict.quantity}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.available}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.books.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-5 tabular-nums font-medium text-[#163A5F]">{b.bookCode}</td>
                  <td className="py-2.5 px-3 font-medium text-[#163A5F]">{lang === 'km' ? b.titleKm || b.title : b.title}</td>
                  <td className="py-2.5 px-3 text-slate-600">{b.author}</td>
                  <td className="py-2.5 px-3 tabular-nums text-slate-500">{b.shelfLocation}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{b.totalQuantity}</td>
                  <td className="py-2.5 px-5 text-right tabular-nums font-semibold text-[#22A06B]">{b.availableQuantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'borrowings' || tab === 'overdue') && (
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.borrowCode}</th>
                <th className="py-3 px-3 font-medium">{dict.borrower}</th>
                <th className="py-3 px-3 font-medium">{dict.borrowDate}</th>
                <th className="py-3 px-3 font-medium">{dict.dueDate}</th>
                <th className="py-3 px-3 font-medium text-right">{dict.overdueDays}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(tab === 'overdue' ? data.overdueRecords : data.borrowings).map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-5 tabular-nums font-medium text-[#163A5F]">{b.borrowCode}</td>
                  <td className="py-2.5 px-3 text-[#163A5F]">{lang === 'km' ? b.borrowerNameKm || b.borrowerName : b.borrowerName}</td>
                  <td className="py-2.5 px-3 tabular-nums text-slate-500">{b.borrowDate}</td>
                  <td className="py-2.5 px-3 tabular-nums text-slate-600">{b.dueDate}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#E74C3C]">{b.overdueDays || 0}</td>
                  <td className="py-2.5 px-5 text-right"><BorrowStatusText status={b.status} lang={lang} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'returns' && (
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.borrowCode}</th>
                <th className="py-3 px-3 font-medium">{dict.borrower}</th>
                <th className="py-3 px-3 font-medium">{dict.returnDate}</th>
                <th className="py-3 px-3 font-medium">{dict.condition}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.overdueDays}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.returnRecords.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-5 tabular-nums font-medium text-[#163A5F]">{r.borrowCode}</td>
                  <td className="py-2.5 px-3 text-[#163A5F]">{lang === 'km' ? r.borrowerNameKm || r.borrowerName : r.borrowerName}</td>
                  <td className="py-2.5 px-3 tabular-nums text-slate-600">{r.returnDate}</td>
                  <td className="py-2.5 px-3 text-slate-600">{dict.conditions[r.conditionNote]}</td>
                  <td className="py-2.5 px-5 text-right tabular-nums">{r.overdueDays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'students' && (
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.studentId}</th>
                <th className="py-3 px-3 font-medium">{dict.fullName}</th>
                <th className="py-3 px-3 font-medium">{dict.className}</th>
                <th className="py-3 px-3 font-medium text-right">Total</th>
                <th className="py-3 px-3 font-medium text-right">{dict.active}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.overdueBooks}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.studentActivity.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-5 tabular-nums font-medium text-[#163A5F]">{s.code}</td>
                  <td className="py-2.5 px-3 text-[#163A5F]">{lang === 'km' ? s.fullNameKm || s.fullName : s.fullName}</td>
                  <td className="py-2.5 px-3 text-slate-600">{s.className}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{s.totalLoans}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#2563EB]">{s.activeLoans}</td>
                  <td className="py-2.5 px-5 text-right tabular-nums text-[#E74C3C]">{s.overdueLoans}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'teachers' && (
        <div className="bg-white rounded-xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F5F7FA]/80 text-slate-500 border-b border-slate-100">
                <th className="py-3 px-5 font-medium">{dict.teacherId}</th>
                <th className="py-3 px-3 font-medium">{dict.fullName}</th>
                <th className="py-3 px-3 font-medium">{dict.department}</th>
                <th className="py-3 px-3 font-medium text-right">Total</th>
                <th className="py-3 px-3 font-medium text-right">{dict.active}</th>
                <th className="py-3 px-5 font-medium text-right">{dict.overdueBooks}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.teacherActivity.map((tc) => (
                <tr key={tc.id}>
                  <td className="py-2.5 px-5 tabular-nums font-medium text-[#163A5F]">{tc.code}</td>
                  <td className="py-2.5 px-3 text-[#163A5F]">{lang === 'km' ? tc.fullNameKm || tc.fullName : tc.fullName}</td>
                  <td className="py-2.5 px-3 text-slate-600">{tc.department}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{tc.totalLoans}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#2563EB]">{tc.activeLoans}</td>
                  <td className="py-2.5 px-5 text-right tabular-nums text-[#E74C3C]">{tc.overdueLoans}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
