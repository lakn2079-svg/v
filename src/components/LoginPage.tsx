import React, { useState } from 'react';
import { Globe, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import type { Language, SafeUser } from '../types/library';
import { apiRequest, setAuthToken } from '../lib/api';
import { t } from '../lib/i18n';
import { SchoolCrest } from './SchoolCrest';

const HERO_IMAGE = '/src/assets/images/school_library_hero_1797819378494.jpg';

export function LoginPage({
  initialized,
  lang,
  onToggleLang,
  onAuthenticated,
}: {
  initialized: boolean;
  lang: Language;
  onToggleLang: () => void;
  onAuthenticated: (user: SafeUser, becameInitialized: boolean) => void;
}) {
  const dict = t(lang);
  const [identifier, setIdentifier] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [heroFailed, setHeroFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (!initialized) {
        const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/setup', {
          method: 'POST',
          body: JSON.stringify({ password, confirmPassword }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, true);
      } else {
        const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-[#F5F7FA]">
      {/* Left Institutional Brand Showcase */}
      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-[#163A5F] flex-col justify-between p-12 text-white">
        {!heroFailed && (
          <img
            src={HERO_IMAGE}
            alt="Khnar High School Library"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(160deg, rgba(15,43,71,0.88) 0%, rgba(22,58,95,0.72) 55%, rgba(15,43,71,0.92) 100%)',
          }}
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <SchoolCrest className="w-12 h-12 shrink-0" />
          <div>
            <p className="text-lg font-semibold tracking-tight leading-snug">
              {lang === 'km' ? 'វិទ្យាល័យ ខ្នារ' : 'Khnar High School'}
            </p>
            <p className="text-xs text-[#F4C542] font-medium">
              {lang === 'km' ? 'Khnar High School' : 'វិទ្យាល័យ ខ្នារ'}
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <p className="text-xs font-medium text-[#F4C542] mb-3 tracking-wide">
            {lang === 'km' ? 'ឆ្នាំសិក្សា ២០២៦–២០២៧' : 'Academic Year 2026–2027'}
          </p>
          <h1
            className="text-3xl xl:text-4xl font-semibold leading-tight text-white mb-4"
            style={{ textWrap: 'balance' }}
          >
            {lang === 'km'
              ? 'ប្រព័ន្ធគ្រប់គ្រងបណ្ណាល័យទំនើប សម្រាប់សិស្ស និងលោកគ្រូអ្នកគ្រូ'
              : 'Modern Digital Library Management for Students & Faculty'}
          </h1>
          <p className="text-sm text-white/80 leading-relaxed max-w-md">
            {lang === 'km'
              ? 'ស្វែងរកសៀវភៅ គ្រប់គ្រងការខ្ចី-សង តាមដានរបាយការណ៍ប្រចាំខែ និងជូនដំណឹងដោយស្វ័យប្រវត្តិ។'
              : 'Browse academic collections, manage borrowing approvals, track returns, and export bilingual reports from one reliable school portal.'}
          </p>

          <div className="grid grid-cols-3 gap-6 mt-10 pt-6 border-t border-white/15">
            <div>
              <p className="text-xl font-semibold text-[#F4C542] tabular-nums">10+</p>
              <p className="text-xs text-white/75 mt-0.5">
                {lang === 'km' ? 'ប្រភេទមុខវិជ្ជា' : 'Subject Categories'}
              </p>
            </div>
            <div>
              <p className="text-xl font-semibold text-[#F4C542] tabular-nums">4</p>
              <p className="text-xs text-white/75 mt-0.5">
                {lang === 'km' ? 'តួនាទីអ្នកប្រើប្រាស់' : 'User Access Roles'}
              </p>
            </div>
            <div>
              <p className="text-xl font-semibold text-[#F4C542] tabular-nums">KH / EN</p>
              <p className="text-xs text-white/75 mt-0.5">
                {lang === 'km' ? 'ប្រព័ន្ធពីរភាសា' : 'Bilingual Interface'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <SchoolCrest className="w-9 h-9" />
            <span className="font-semibold text-[#163A5F] text-sm">{dict.schoolName}</span>
          </div>
          <div className="hidden lg:block" />
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#163A5F] hover:bg-[#EAF3FA] transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>{lang === 'en' ? 'ភាសាខ្មែរ' : 'English'}</span>
          </button>
        </div>

        <div className="w-full max-w-sm mx-auto my-auto py-8">
          <div className="mb-7">
            {!initialized && (
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2563EB] mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>{lang === 'km' ? 'ការកំណត់សុវត្ថិភាពដំបូង' : 'Initial Security Setup'}</span>
              </div>
            )}
            <h2 className="text-2xl font-semibold text-[#163A5F] leading-snug">
              {initialized ? dict.welcomeBack : dict.setupTitle}
            </h2>
            <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
              {initialized ? dict.loginSubtitle : dict.setupSubtitle}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {initialized && (
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1.5">
                  {dict.usernameOrEmail}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin / librarian / student / teacher"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 bg-[#F5F7FA]/60 text-[#163A5F] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#163A5F] mb-1.5">
                {dict.password}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={initialized ? 1 : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={initialized ? '••••••••' : 'Minimum 6 characters'}
                  className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-lg border border-slate-200 bg-[#F5F7FA]/60 text-[#163A5F] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#163A5F]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!initialized && (
              <div>
                <label className="block text-xs font-medium text-[#163A5F] mb-1.5">
                  {dict.confirmPassword}
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 bg-[#F5F7FA]/60 text-[#163A5F] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition"
                />
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-100 text-xs font-medium text-[#E74C3C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? dict.loading : initialized ? dict.login : dict.setupButton}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
            {!initialized ? (
              <p>{dict.setupNote}</p>
            ) : (
              <div>
                <p className="font-medium text-[#163A5F] mb-2">{dict.sampleAccountsHint}</p>
                <div className="flex flex-wrap gap-2">
                  {(['admin', 'librarian', 'student', 'teacher'] as const).map((roleUser) => (
                    <button
                      key={roleUser}
                      type="button"
                      onClick={() => setIdentifier(roleUser)}
                      className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                        identifier === roleUser
                          ? 'bg-[#EAF3FA] border-[#2563EB]/40 text-[#2563EB]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {dict.roles[roleUser]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-[11px] text-slate-400 text-center">
          © 2026 {dict.schoolName} · {dict.libraryName}
        </p>
      </div>
    </div>
  );
}
