import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AppNotification,
  Book,
  BookStatus,
  BorrowStatus,
  Borrowing,
  Category,
  LibrarySettings,
  ReturnRecord,
  Student,
  Teacher,
  UserRole,
} from './src/types/library.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname.endsWith(`${path.sep}dist`) ? path.resolve(__dirname, '..') : __dirname;
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'khnar_library.json');
const SQL_FILE = path.resolve(ROOT_DIR, 'database', 'khnar_library.sql');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface StoredUser {
  id: number;
  username: string;
  fullName: string;
  fullNameKm?: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  phone?: string;
  profileImage?: string;
  linkedStudentId?: number | null;
  linkedTeacherId?: number | null;
  status: 'active' | 'inactive';
  createdAt: string;
}

interface DatabaseSchema {
  initialized: boolean;
  counters: {
    users: number;
    categories: number;
    books: number;
    students: number;
    teachers: number;
    borrowings: number;
    returns: number;
    notifications: number;
  };
  users: StoredUser[];
  categories: Category[];
  books: Book[];
  students: Student[];
  teachers: Teacher[];
  borrowings: Borrowing[];
  returns: ReturnRecord[];
  notifications: AppNotification[];
  settings: LibrarySettings;
}

interface SessionRecord {
  userId: number;
  role: UserRole;
  expiresAt: number;
}

const sessions = new Map<string, SessionRecord>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// =====================================================================
// PASSWORD & TOKEN HELPERS
// =====================================================================
function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  if (!hash || !salt) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function createSession(user: StoredUser): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    userId: user.id,
    role: user.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function toSafeUser(user: StoredUser) {
  const { passwordHash: _ph, passwordSalt: _ps, ...safe } = user;
  return safe;
}

function sanitizeText(val: unknown, maxLen = 240): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidDateString(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && !Number.isNaN(Date.parse(dateStr));
}

function isValidSafeUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/images/') || url.startsWith('/api/uploads/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function computeOverdueDays(dueDate: string, status: BorrowStatus): number {
  if (status === 'returned' || status === 'rejected' || status === 'pending') return 0;
  const due = new Date(`${dueDate}T00:00:00Z`).getTime();
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  if (today <= due) return 0;
  return Math.floor((today - due) / (1000 * 60 * 60 * 24));
}

function computeBookStatus(available: number, total: number, currentStatus?: BookStatus): BookStatus {
  if (currentStatus === 'archived') return 'archived';
  if (available <= 0) return 'out_of_stock';
  if (available <= Math.max(2, Math.floor(total * 0.25))) return 'low_stock';
  return 'available';
}

// =====================================================================
// SEED DATA
// =====================================================================
function createSeedDatabase(): DatabaseSchema {
  const today = formatDateOffset(0);

  const categories: Category[] = [
    { id: 1, nameEn: 'Mathematics', nameKm: 'គណិតវិទ្យា', code: 'MATH', description: 'Algebra, geometry, calculus, and national exam prep' },
    { id: 2, nameEn: 'Physics', nameKm: 'រូបវិទ្យា', code: 'PHYS', description: 'Mechanics, optics, electricity, and waves' },
    { id: 3, nameEn: 'Chemistry', nameKm: 'គីមីវិទ្យា', code: 'CHEM', description: 'Organic, inorganic, and laboratory practice' },
    { id: 4, nameEn: 'Biology', nameKm: 'ជីវវិទ្យា', code: 'BIO', description: 'Botany, genetics, anatomy, and ecology' },
    { id: 5, nameEn: 'Khmer Literature', nameKm: 'អក្សរសាស្ត្រខ្មែរ', code: 'KHM', description: 'Classic novels, poetry, grammar, and essays' },
    { id: 6, nameEn: 'English', nameKm: 'ភាសាអង់គ្លេស', code: 'ENG', description: 'Grammar, reading, and academic writing' },
    { id: 7, nameEn: 'History', nameKm: 'ប្រវត្តិវិទ្យា', code: 'HIST', description: 'Cambodian heritage and modern world history' },
    { id: 8, nameEn: 'Geography', nameKm: 'ភូមិវិទ្យា', code: 'GEO', description: 'Physical geography, climate, and cartography' },
    { id: 9, nameEn: 'Information Technology', nameKm: 'ព័ត៌មានវិទ្យា', code: 'IT', description: 'Programming, networking, and digital literacy' },
    { id: 10, nameEn: 'General Knowledge', nameKm: 'ចំណេះដឹងទូទៅ', code: 'GEN', description: 'Encyclopedias, leadership, and study skills' },
  ];

  const books: Book[] = [
    {
      id: 1,
      bookCode: 'KHS-0001',
      isbn: '978-99963-101-1',
      title: 'Advanced Mathematics Grade 12',
      titleKm: 'គណិតវិទ្យា កម្រិតខ្ពស់ ថ្នាក់ទី១២',
      author: 'Dr. Sokha Chan',
      categoryId: 1,
      publisher: 'MoEYS Publishing',
      publicationYear: 2024,
      description: 'Comprehensive guide covering limits, derivatives, integrals, complex numbers, and probability for BacII national exam preparation.',
      coverImage: '/src/assets/images/book_cover_math_1797819377274.jpg',
      coverTheme: 'math',
      totalQuantity: 18,
      availableQuantity: 13,
      shelfLocation: 'A-101',
      status: 'available',
      createdAt: formatDateOffset(-120),
    },
    {
      id: 2,
      bookCode: 'KHS-0002',
      isbn: '978-99963-102-8',
      title: 'Principles of Optics & Waves',
      titleKm: 'គោលការណ៍អុបទិក និងរលក',
      author: 'Prof. Dara Lim',
      categoryId: 2,
      publisher: 'Angkor Academic Press',
      publicationYear: 2023,
      description: 'Clear conceptual explanations and worked problems on light refraction, wave interference, acoustics, and modern physics.',
      coverImage: '/src/assets/images/book_cover_physics_1797819379223.jpg',
      coverTheme: 'physics',
      totalQuantity: 14,
      availableQuantity: 9,
      shelfLocation: 'B-204',
      status: 'available',
      createdAt: formatDateOffset(-110),
    },
    {
      id: 3,
      bookCode: 'KHS-0003',
      isbn: '978-99963-103-5',
      title: 'Treasury of Khmer Classical Literature',
      titleKm: 'កម្រងអក្សរសាស្ត្រខ្មែរបុរាណ',
      author: 'Keng Vannsak & Committee',
      categoryId: 5,
      publisher: 'Buddhist Institute Press',
      publicationYear: 2022,
      description: 'Annotated anthology of classic Cambodian novels, poetic forms, proverbs, and literary analysis for high school scholars.',
      coverImage: '/src/assets/images/book_cover_khmer_lit_1797819379650.jpg',
      coverTheme: 'khmer',
      totalQuantity: 20,
      availableQuantity: 15,
      shelfLocation: 'C-102',
      status: 'available',
      createdAt: formatDateOffset(-100),
    },
    {
      id: 4,
      bookCode: 'KHS-0004',
      isbn: '978-99963-104-2',
      title: 'Modern Botany & Cell Biology',
      titleKm: 'រុក្ខសាស្ត្រ និងជីវវិទ្យាកោសិកា',
      author: 'Dr. Sopheak Heng',
      categoryId: 4,
      publisher: 'MoEYS Publishing',
      publicationYear: 2025,
      description: 'Illustrated exploration of plant physiology, cellular division, DNA genetics, and Cambodian biodiversity.',
      coverImage: '/src/assets/images/book_cover_biology_1797819379177.jpg',
      coverTheme: 'biology',
      totalQuantity: 12,
      availableQuantity: 8,
      shelfLocation: 'B-310',
      status: 'available',
      createdAt: formatDateOffset(-95),
    },
    {
      id: 5,
      bookCode: 'KHS-0005',
      isbn: '978-99963-105-9',
      title: 'Foundations of Computer Science',
      titleKm: 'មូលដ្ឋានគ្រឹះវិទ្យាសាស្ត្រកុំព្យូទ័រ',
      author: 'Vibol Nhem',
      categoryId: 9,
      publisher: 'Phnom Penh Tech Books',
      publicationYear: 2025,
      description: 'Introduction to algorithms, web development fundamentals, database design, and responsible digital citizenship.',
      coverImage: '/src/assets/images/book_cover_it_1797819379960.jpg',
      coverTheme: 'it',
      totalQuantity: 16,
      availableQuantity: 11,
      shelfLocation: 'D-105',
      status: 'available',
      createdAt: formatDateOffset(-90),
    },
    {
      id: 6,
      bookCode: 'KHS-0006',
      isbn: '978-99963-106-6',
      title: 'Organic Chemistry Essentials',
      titleKm: 'គីមីវិទ្យាសរីរាង្គសំខាន់ៗ',
      author: 'Channary Ros',
      categoryId: 3,
      publisher: 'MoEYS Publishing',
      publicationYear: 2023,
      description: 'Hydrocarbons, functional groups, reaction mechanisms, and safe laboratory titration procedures.',
      coverImage: '',
      coverTheme: 'chemistry',
      totalQuantity: 10,
      availableQuantity: 2,
      shelfLocation: 'B-212',
      status: 'low_stock',
      createdAt: formatDateOffset(-88),
    },
    {
      id: 7,
      bookCode: 'KHS-0007',
      isbn: '978-99963-107-3',
      title: 'Academic English Reading & Writing',
      titleKm: 'ការអាន និងសរសេរភាសាអង់គ្លេសសិក្សា',
      author: 'Sreymom Pich',
      categoryId: 6,
      publisher: 'Cambridge Khmer Edition',
      publicationYear: 2024,
      description: 'Structured essays, vocabulary building, reading strategies, and grammar mastery for Grades 10 to 12.',
      coverImage: '',
      coverTheme: 'english',
      totalQuantity: 15,
      availableQuantity: 12,
      shelfLocation: 'C-208',
      status: 'available',
      createdAt: formatDateOffset(-82),
    },
    {
      id: 8,
      bookCode: 'KHS-0008',
      isbn: '978-99963-108-0',
      title: 'History of Cambodia & Angkor',
      titleKm: 'ប្រវត្តិសាស្ត្រកម្ពុជា និងសម័យអង្គរ',
      author: 'Prof. Bunthoeurn Keo',
      categoryId: 7,
      publisher: 'Royal Academy Press',
      publicationYear: 2021,
      description: 'Primary-source history spanning the Funan, Chenla, Angkorian empire, and contemporary Cambodian society.',
      coverImage: '',
      coverTheme: 'history',
      totalQuantity: 11,
      availableQuantity: 9,
      shelfLocation: 'E-101',
      status: 'available',
      createdAt: formatDateOffset(-75),
    },
    {
      id: 9,
      bookCode: 'KHS-0009',
      isbn: '978-99963-109-7',
      title: 'Physical Geography of Southeast Asia',
      titleKm: 'ភូមិវិទ្យារូបវិទ្យាអាស៊ីអាគ្នេយ៍',
      author: 'Ratha Seng',
      categoryId: 8,
      publisher: 'MoEYS Publishing',
      publicationYear: 2022,
      description: 'Monsoon climate systems, Mekong basin hydrology, topography, and environmental sustainability.',
      coverImage: '',
      coverTheme: 'geography',
      totalQuantity: 9,
      availableQuantity: 7,
      shelfLocation: 'E-203',
      status: 'available',
      createdAt: formatDateOffset(-70),
    },
    {
      id: 10,
      bookCode: 'KHS-0010',
      isbn: '978-99963-110-3',
      title: 'Geometry & Trigonometry Workbook',
      titleKm: 'សៀវភៅលំហាត់ធរណីមាត្រ និងត្រីកោណមាត្រ',
      author: 'Kosal Meas',
      categoryId: 1,
      publisher: 'Kampong Thom Education',
      publicationYear: 2024,
      description: 'Over 450 graded practice problems with step-by-step diagrams for Grade 10 and Grade 11 learners.',
      coverImage: '/src/assets/images/book_cover_math_1797819377274.jpg',
      coverTheme: 'math',
      totalQuantity: 14,
      availableQuantity: 10,
      shelfLocation: 'A-108',
      status: 'available',
      createdAt: formatDateOffset(-65),
    },
    {
      id: 11,
      bookCode: 'KHS-0011',
      isbn: '978-99963-111-0',
      title: 'Study Habits & Student Leadership',
      titleKm: 'ទម្លាប់សិក្សា និងភាពជាអ្នកដឹកនាំយុវជន',
      author: 'Maly Chhim',
      categoryId: 10,
      publisher: 'Youth Literacy Foundation',
      publicationYear: 2025,
      description: 'Practical time management, note-taking methods, exam preparation psychology, and community leadership.',
      coverImage: '',
      coverTheme: 'general',
      totalQuantity: 8,
      availableQuantity: 0,
      shelfLocation: 'F-104',
      status: 'out_of_stock',
      createdAt: formatDateOffset(-60),
    },
    {
      id: 12,
      bookCode: 'KHS-0012',
      isbn: '978-99963-112-7',
      title: 'Database & SQL Practical Guide',
      titleKm: 'មគ្គុទ្ទេសក៍អនុវត្តមូលដ្ឋានទិន្នន័យ និង SQL',
      author: 'Piseth Vong',
      categoryId: 9,
      publisher: 'Phnom Penh Tech Books',
      publicationYear: 2024,
      description: 'Relational database modeling, normalization, MySQL queries, and building school web applications.',
      coverImage: '/src/assets/images/book_cover_it_1797819379960.jpg',
      coverTheme: 'it',
      totalQuantity: 10,
      availableQuantity: 8,
      shelfLocation: 'D-112',
      status: 'available',
      createdAt: formatDateOffset(-55),
    },
  ];

  const students: Student[] = [
    { id: 1, studentCode: 'STU-2026-001', fullName: 'Sreypich Sok', fullNameKm: 'សុខ ស្រីពេជ្រ', gender: 'female', dateOfBirth: '2009-04-12', grade: '12', className: '12A', phone: '012 411 203', email: 'sreypich.sok@student.khnar.edu.kh', address: 'Khnar Village, Kampong Thom', createdAt: formatDateOffset(-140) },
    { id: 2, studentCode: 'STU-2026-002', fullName: 'Vichea Chea', fullNameKm: 'ជា វិជ្ជា', gender: 'male', dateOfBirth: '2009-08-25', grade: '12', className: '12A', phone: '015 882 104', email: 'vichea.chea@student.khnar.edu.kh', address: 'Trapeang Russey Commune', createdAt: formatDateOffset(-138) },
    { id: 3, studentCode: 'STU-2026-003', fullName: 'Kanha Tep', fullNameKm: 'ទេព កញ្ញា', gender: 'female', dateOfBirth: '2010-01-19', grade: '11', className: '11B', phone: '077 509 321', email: 'kanha.tep@student.khnar.edu.kh', address: 'Khnar Commune, Kampong Thom', createdAt: formatDateOffset(-135) },
    { id: 4, studentCode: 'STU-2026-004', fullName: 'Rithy Phan', fullNameKm: 'ផាន រិទ្ធី', gender: 'male', dateOfBirth: '2010-06-07', grade: '11', className: '11A', phone: '089 340 778', email: 'rithy.phan@student.khnar.edu.kh', address: 'Sala Visai Commune', createdAt: formatDateOffset(-130) },
    { id: 5, studentCode: 'STU-2026-005', fullName: 'Dalin Nou', fullNameKm: 'នូ ដាលីន', gender: 'female', dateOfBirth: '2011-02-14', grade: '10', className: '10C', phone: '096 221 9045', email: 'dalin.nou@student.khnar.edu.kh', address: 'Khnar Village, Kampong Thom', createdAt: formatDateOffset(-126) },
    { id: 6, studentCode: 'STU-2026-006', fullName: 'Pisey Horn', fullNameKm: 'ហ៊ន ពិសី', gender: 'female', dateOfBirth: '2009-11-30', grade: '12', className: '12B', phone: '017 654 221', email: 'pisey.horn@student.khnar.edu.kh', address: 'Prasat Balangk District', createdAt: formatDateOffset(-122) },
    { id: 7, studentCode: 'STU-2026-007', fullName: 'Makara Sun', fullNameKm: 'ស៊ុន មករា', gender: 'male', dateOfBirth: '2011-01-03', grade: '10', className: '10A', phone: '092 773 410', email: 'makara.sun@student.khnar.edu.kh', address: 'Chhouk Khsach Commune', createdAt: formatDateOffset(-118) },
    { id: 8, studentCode: 'STU-2026-008', fullName: 'Bopha Kim', fullNameKm: 'គីម បុប្ផា', gender: 'female', dateOfBirth: '2010-09-22', grade: '11', className: '11C', phone: '010 912 334', email: 'bopha.kim@student.khnar.edu.kh', address: 'Khnar Commune, Kampong Thom', createdAt: formatDateOffset(-115) },
  ];

  const teachers: Teacher[] = [
    { id: 1, teacherCode: 'TCH-2026-001', fullName: 'Sokhom Mao', fullNameKm: 'ម៉ៅ សុខុម', gender: 'male', department: 'Mathematics', phone: '012 900 142', email: 'sokhom.mao@khnar.edu.kh', createdAt: formatDateOffset(-200) },
    { id: 2, teacherCode: 'TCH-2026-002', fullName: 'Chanthou Ly', fullNameKm: 'លី ចាន់ធូ', gender: 'female', department: 'Khmer Literature', phone: '011 540 882', email: 'chanthou.ly@khnar.edu.kh', createdAt: formatDateOffset(-195) },
    { id: 3, teacherCode: 'TCH-2026-003', fullName: 'Vannak Sam', fullNameKm: 'សំ វណ្ណៈ', gender: 'male', department: 'Physics', phone: '017 338 905', email: 'vannak.sam@khnar.edu.kh', createdAt: formatDateOffset(-190) },
    { id: 4, teacherCode: 'TCH-2026-004', fullName: 'Sotheavy Keo', fullNameKm: 'កែវ សុធាវី', gender: 'female', department: 'Biology', phone: '092 412 670', email: 'sotheavy.keo@khnar.edu.kh', createdAt: formatDateOffset(-185) },
    { id: 5, teacherCode: 'TCH-2026-005', fullName: 'Narong Touch', fullNameKm: 'ទូច ណារ៉ុង', gender: 'male', department: 'Information Technology', phone: '078 214 553', email: 'narong.touch@khnar.edu.kh', createdAt: formatDateOffset(-180) },
    { id: 6, teacherCode: 'TCH-2026-006', fullName: 'Sreyneang Ouk', fullNameKm: 'អ៊ុក ស្រីនាង', gender: 'female', department: 'English', phone: '088 730 119', email: 'sreyneang.ouk@khnar.edu.kh', createdAt: formatDateOffset(-175) },
  ];

  const borrowings: Borrowing[] = [
    {
      id: 1, borrowCode: 'BRW-2026-001', borrowerType: 'student', borrowerId: 1,
      requestedByUserId: 3, approvedByUserId: 2,
      borrowDate: formatDateOffset(-5), dueDate: formatDateOffset(2), status: 'borrowed',
      notes: 'BacII exam preparation', items: [{ bookId: 1, quantity: 1, returnedQuantity: 0 }],
      createdAt: formatDateOffset(-5),
    },
    {
      id: 2, borrowCode: 'BRW-2026-002', borrowerType: 'student', borrowerId: 2,
      requestedByUserId: null, approvedByUserId: 2,
      borrowDate: formatDateOffset(-12), dueDate: formatDateOffset(-5), status: 'overdue',
      notes: 'Lab optics project', items: [{ bookId: 2, quantity: 1, returnedQuantity: 0 }],
      createdAt: formatDateOffset(-12),
    },
    {
      id: 3, borrowCode: 'BRW-2026-003', borrowerType: 'teacher', borrowerId: 1,
      requestedByUserId: 4, approvedByUserId: 2,
      borrowDate: formatDateOffset(-8), dueDate: formatDateOffset(6), status: 'borrowed',
      notes: 'Class 12A reference', items: [{ bookId: 10, quantity: 2, returnedQuantity: 0 }, { bookId: 1, quantity: 1, returnedQuantity: 0 }],
      createdAt: formatDateOffset(-8),
    },
    {
      id: 4, borrowCode: 'BRW-2026-004', borrowerType: 'student', borrowerId: 3,
      requestedByUserId: null, approvedByUserId: null,
      borrowDate: today, dueDate: formatDateOffset(7), status: 'pending',
      notes: 'Requested via student portal', items: [{ bookId: 3, quantity: 1, returnedQuantity: 0 }],
      createdAt: today,
    },
    {
      id: 5, borrowCode: 'BRW-2026-005', borrowerType: 'student', borrowerId: 4,
      requestedByUserId: null, approvedByUserId: 2,
      borrowDate: formatDateOffset(-14), dueDate: formatDateOffset(-7), status: 'returned',
      notes: 'Completed essay assignment', items: [{ bookId: 8, quantity: 1, returnedQuantity: 1 }],
      createdAt: formatDateOffset(-14),
    },
    {
      id: 6, borrowCode: 'BRW-2026-006', borrowerType: 'teacher', borrowerId: 5,
      requestedByUserId: null, approvedByUserId: 2,
      borrowDate: formatDateOffset(-20), dueDate: formatDateOffset(-6), status: 'returned',
      notes: 'SQL lab preparation', items: [{ bookId: 5, quantity: 1, returnedQuantity: 1 }, { bookId: 12, quantity: 1, returnedQuantity: 1 }],
      createdAt: formatDateOffset(-20),
    },
    {
      id: 7, borrowCode: 'BRW-2026-007', borrowerType: 'student', borrowerId: 6,
      requestedByUserId: null, approvedByUserId: 2,
      borrowDate: formatDateOffset(-10), dueDate: formatDateOffset(-3), status: 'overdue',
      notes: 'Organic chemistry review', items: [{ bookId: 6, quantity: 1, returnedQuantity: 0 }],
      createdAt: formatDateOffset(-10),
    },
    {
      id: 8, borrowCode: 'BRW-2026-008', borrowerType: 'student', borrowerId: 5,
      requestedByUserId: null, approvedByUserId: null,
      borrowDate: today, dueDate: formatDateOffset(7), status: 'pending',
      notes: 'Botany chapter presentation', items: [{ bookId: 4, quantity: 1, returnedQuantity: 0 }],
      createdAt: today,
    },
    {
      id: 9, borrowCode: 'BRW-2026-009', borrowerType: 'teacher', borrowerId: 2,
      requestedByUserId: null, approvedByUserId: 2,
      borrowDate: formatDateOffset(-3), dueDate: formatDateOffset(11), status: 'approved',
      notes: 'Ready for pickup at Desk 1', items: [{ bookId: 3, quantity: 2, returnedQuantity: 0 }],
      createdAt: formatDateOffset(-3),
    },
    {
      id: 10, borrowCode: 'BRW-2026-010', borrowerType: 'student', borrowerId: 7,
      requestedByUserId: null, approvedByUserId: 2,
      borrowDate: formatDateOffset(-18), dueDate: formatDateOffset(-11), status: 'returned',
      notes: 'Returned in good condition', items: [{ bookId: 7, quantity: 1, returnedQuantity: 1 }],
      createdAt: formatDateOffset(-18),
    },
    {
      id: 11, borrowCode: 'BRW-2026-011', borrowerType: 'student', borrowerId: 8,
      requestedByUserId: null, approvedByUserId: 2,
      borrowDate: formatDateOffset(-6), dueDate: formatDateOffset(1), status: 'rejected',
      notes: 'Book temporarily out of stock', items: [{ bookId: 11, quantity: 1, returnedQuantity: 0 }],
      createdAt: formatDateOffset(-6),
    },
  ];

  const returns: ReturnRecord[] = [
    {
      id: 1, borrowingId: 5, processedByUserId: 2,
      returnDate: formatDateOffset(-8), overdueDays: 0, conditionNote: 'good',
      remarks: 'All pages intact', createdAt: formatDateOffset(-8),
    },
    {
      id: 2, borrowingId: 6, processedByUserId: 2,
      returnDate: formatDateOffset(-5), overdueDays: 1, conditionNote: 'good',
      remarks: 'Returned one day after deadline', createdAt: formatDateOffset(-5),
    },
    {
      id: 3, borrowingId: 10, processedByUserId: 2,
      returnDate: formatDateOffset(-12), overdueDays: 0, conditionNote: 'fair',
      remarks: 'Minor cover wear', createdAt: formatDateOffset(-12),
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 1, userId: null, targetRole: 'librarian', type: 'request_submitted',
      titleEn: 'New borrowing request submitted',
      titleKm: 'មានសំណើខ្ចីសៀវភៅថ្មី',
      messageEn: 'Kanha Tep (11B) requested "Treasury of Khmer Classical Literature".',
      messageKm: 'សិស្ស ទេព កញ្ញា (11B) បានស្នើខ្ចីសៀវភៅ "កម្រងអក្សរសាស្ត្រខ្មែរបុរាណ"។',
      isRead: false, createdAt: formatDateOffset(0),
    },
    {
      id: 2, userId: null, targetRole: 'admin', type: 'overdue',
      titleEn: 'Overdue book alert (5 days)',
      titleKm: 'ជូនដំណឹងសៀវភៅហួសកាលកំណត់ (៥ ថ្ងៃ)',
      messageEn: 'Vichea Chea (12A) has not returned "Principles of Optics & Waves".',
      messageKm: 'សិស្ស ជា វិជ្ជា (12A) មិនទាន់សងសៀវភៅ "គោលការណ៍អុបទិក និងរលក"។',
      isRead: false, createdAt: formatDateOffset(-1),
    },
    {
      id: 3, userId: null, targetRole: 'librarian', type: 'request_submitted',
      titleEn: 'New borrowing request submitted',
      titleKm: 'មានសំណើខ្ចីសៀវភៅថ្មី',
      messageEn: 'Dalin Nou (10C) requested "Modern Botany & Cell Biology".',
      messageKm: 'សិស្ស នូ ដាលីន (10C) បានស្នើខ្ចីសៀវភៅ "រុក្ខសាស្ត្រ និងជីវវិទ្យាកោសិកា"។',
      isRead: false, createdAt: formatDateOffset(0),
    },
    {
      id: 4, userId: 3, targetRole: 'student', type: 'due_soon',
      titleEn: 'Upcoming return deadline',
      titleKm: 'ជិតដល់ថ្ងៃកំណត់សងសៀវភៅ',
      messageEn: 'Please return "Advanced Mathematics Grade 12" within 2 days.',
      messageKm: 'សូមសងសៀវភៅ "គណិតវិទ្យា កម្រិតខ្ពស់ ថ្នាក់ទី១២" ក្នុងរយៈពេល ២ ថ្ងៃទៀត។',
      isRead: false, createdAt: formatDateOffset(0),
    },
    {
      id: 5, userId: 4, targetRole: 'teacher', type: 'request_approved',
      titleEn: 'Borrowing approved',
      titleKm: 'សំណើខ្ចីសៀវភៅត្រូវបានអនុម័ត',
      messageEn: 'Your loan BRW-2026-003 for Mathematics references is active.',
      messageKm: 'សំណើខ្ចីលេខ BRW-2026-003 របស់លោកគ្រូត្រូវបានអនុម័តរួចរាល់។',
      isRead: true, createdAt: formatDateOffset(-8),
    },
    {
      id: 6, userId: null, targetRole: 'all', type: 'book_returned',
      titleEn: 'Book returned successfully',
      titleKm: 'បានសងសៀវភៅដោយជោគជ័យ',
      messageEn: 'Rithy Phan returned "History of Cambodia & Angkor" in good condition.',
      messageKm: 'សិស្ស ផាន រិទ្ធី បានសងសៀវភៅ "ប្រវត្តិសាស្ត្រកម្ពុជា និងសម័យអង្គរ" ក្នុងស្ថានភាពល្អ។',
      isRead: true, createdAt: formatDateOffset(-8),
    },
  ];

  const settings: LibrarySettings = {
    schoolNameEn: 'Khnar High School',
    schoolNameKm: 'វិទ្យាល័យ ខ្នារ',
    libraryNameEn: 'Khnar High School Library',
    libraryNameKm: 'បណ្ណាល័យ វិទ្យាល័យ ខ្នារ',
    defaultLoanDaysStudent: 7,
    defaultLoanDaysTeacher: 14,
    maxBooksStudent: 3,
    maxBooksTeacher: 6,
    academicYear: '2026-2027',
    schoolAddress: 'Khnar Commune, Kampong Thom Province, Cambodia',
    schoolPhone: '+855 12 345 678',
    schoolEmail: 'library@khnarhighschool.edu.kh',
  };

  return {
    initialized: false,
    counters: {
      users: 4,
      categories: categories.length,
      books: books.length,
      students: students.length,
      teachers: teachers.length,
      borrowings: borrowings.length,
      returns: returns.length,
      notifications: notifications.length,
    },
    users: [],
    categories,
    books,
    students,
    teachers,
    borrowings,
    returns,
    notifications,
    settings,
  };
}

function seedAccountsWithPassword(db: DatabaseSchema, initialPassword: string) {
  const mk = (pass: string) => hashPassword(pass);
  const adminCred = mk(initialPassword);
  const libCred = mk(initialPassword);
  const stuCred = mk(initialPassword);
  const tchCred = mk(initialPassword);
  const now = new Date().toISOString().slice(0, 10);

  db.users = [
    {
      id: 1,
      username: 'admin',
      fullName: 'Administrator',
      fullNameKm: 'អ្នកគ្រប់គ្រងប្រព័ន្ធ',
      email: 'admin@khnar.edu.kh',
      passwordHash: adminCred.hash,
      passwordSalt: adminCred.salt,
      role: 'admin',
      phone: '012 345 678',
      status: 'active',
      createdAt: now,
    },
    {
      id: 2,
      username: 'librarian',
      fullName: 'Sophea Meng',
      fullNameKm: 'ម៉េង សុភា',
      email: 'librarian@khnar.edu.kh',
      passwordHash: libCred.hash,
      passwordSalt: libCred.salt,
      role: 'librarian',
      phone: '011 224 890',
      status: 'active',
      createdAt: now,
    },
    {
      id: 3,
      username: 'student',
      fullName: 'Sreypich Sok',
      fullNameKm: 'សុខ ស្រីពេជ្រ',
      email: 'sreypich.sok@student.khnar.edu.kh',
      passwordHash: stuCred.hash,
      passwordSalt: stuCred.salt,
      role: 'student',
      phone: '012 411 203',
      linkedStudentId: 1,
      status: 'active',
      createdAt: now,
    },
    {
      id: 4,
      username: 'teacher',
      fullName: 'Sokhom Mao',
      fullNameKm: 'ម៉ៅ សុខុម',
      email: 'sokhom.mao@khnar.edu.kh',
      passwordHash: tchCred.hash,
      passwordSalt: tchCred.salt,
      role: 'teacher',
      phone: '012 900 142',
      linkedTeacherId: 1,
      status: 'active',
      createdAt: now,
    },
  ];
  db.counters.users = 4;
  db.initialized = true;
}

function loadDatabase(): DatabaseSchema {
  if (fs.existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.books)) {
        return parsed;
      }
    } catch {
      // Fallback to fresh seed if file is corrupted
    }
  }
  const seeded = createSeedDatabase();
  const envAdminPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  if (envAdminPass && envAdminPass.length >= 6) {
    seedAccountsWithPassword(seeded, envAdminPass);
  }
  saveDatabase(seeded);
  return seeded;
}

function saveDatabase(data: DatabaseSchema) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempPath, DB_FILE);
}

const db = loadDatabase();

// Reconcile env-provided ADMIN_INITIAL_PASSWORD on boot if explicitly set
const envBootPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim();
if (envBootPassword && envBootPassword.length >= 6) {
  if (!db.initialized || db.users.length === 0) {
    seedAccountsWithPassword(db, envBootPassword);
    saveDatabase(db);
  } else {
    const adminUser = db.users.find((u) => u.role === 'admin' && u.username === 'admin');
    if (adminUser) {
      const updated = hashPassword(envBootPassword);
      adminUser.passwordHash = updated.hash;
      adminUser.passwordSalt = updated.salt;
      saveDatabase(db);
    }
  }
}

function refreshOverdueStatuses() {
  let changed = false;
  for (const brw of db.borrowings) {
    if (brw.status === 'borrowed' || brw.status === 'overdue') {
      const overdue = computeOverdueDays(brw.dueDate, brw.status);
      if (overdue > 0 && brw.status !== 'overdue') {
        brw.status = 'overdue';
        changed = true;
      }
    }
  }
  if (changed) saveDatabase(db);
}

function enrichBorrowing(b: Borrowing): Borrowing {
  const borrower =
    b.borrowerType === 'student'
      ? db.students.find((s) => s.id === b.borrowerId)
      : db.teachers.find((t) => t.id === b.borrowerId);
  const borrowerCode =
    b.borrowerType === 'student'
      ? (borrower as Student | undefined)?.studentCode
      : (borrower as Teacher | undefined)?.teacherCode;

  return {
    ...b,
    borrowerName: borrower?.fullName || 'Unknown',
    borrowerNameKm: borrower?.fullNameKm || borrower?.fullName || '',
    borrowerCode: borrowerCode || '',
    overdueDays: computeOverdueDays(b.dueDate, b.status),
    items: b.items.map((item) => {
      const bk = db.books.find((x) => x.id === item.bookId);
      return {
        ...item,
        bookTitle: bk?.title || 'Deleted Book',
        bookTitleKm: bk?.titleKm || bk?.title || '',
        bookCode: bk?.bookCode || '',
        coverImage: bk?.coverImage || '',
      };
    }),
  };
}

function pushNotification(params: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>) {
  db.counters.notifications += 1;
  db.notifications.unshift({
    id: db.counters.notifications,
    ...params,
    isRead: false,
    createdAt: new Date().toISOString().slice(0, 10),
  });
  if (db.notifications.length > 80) {
    db.notifications = db.notifications.slice(0, 80);
  }
}

// =====================================================================
// EXPRESS APP & MIDDLEWARE
// =====================================================================
interface AuthRequest extends Request {
  user?: StoredUser;
  token?: string;
}

const app = express();
app.use(express.json({ limit: '4mb' }));

// Security headers suitable for iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  const user = db.users.find((u) => u.id === session.userId && u.status === 'active');
  if (!user) {
    sessions.delete(token);
    return res.status(401).json({ error: 'Account inactive or not found.' });
  }
  req.user = user;
  req.token = token;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    next();
  };
}

// =====================================================================
// AUTH ROUTES
// =====================================================================
app.get('/api/auth/status', (_req, res) => {
  res.json({
    initialized: db.initialized && db.users.length > 0,
    envOverride: Boolean(process.env.ADMIN_INITIAL_PASSWORD?.trim()),
    schoolNameEn: db.settings.schoolNameEn,
    schoolNameKm: db.settings.schoolNameKm,
  });
});

app.post('/api/auth/setup', (req, res) => {
  if (db.initialized && db.users.length > 0) {
    return res.status(403).json({ error: 'System is already initialized. Please sign in.' });
  }
  const adminPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (adminPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  if (adminPassword !== confirmPassword) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }
  seedAccountsWithPassword(db, adminPassword);
  saveDatabase(db);
  const admin = db.users.find((u) => u.role === 'admin')!;
  const token = createSession(admin);
  res.status(201).json({ token, user: toSafeUser(admin) });
});

app.post('/api/auth/login', (req, res) => {
  const identifier = sanitizeText(req.body?.identifier || req.body?.username || req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Please enter username/email and password.' });
  }
  const user = db.users.find(
    (u) => u.username.toLowerCase() === identifier || u.email.toLowerCase() === identifier
  );
  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'This account is inactive.' });
  }
  const token = createSession(user);
  res.json({ token, user: toSafeUser(user) });
});

app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res) => {
  if (req.token) sessions.delete(req.token);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: toSafeUser(req.user!) });
});

app.put('/api/auth/profile', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  const fullName = sanitizeText(req.body?.fullName, 120);
  const fullNameKm = sanitizeText(req.body?.fullNameKm, 120);
  const phone = sanitizeText(req.body?.phone, 30);
  const profileImage = sanitizeText(req.body?.profileImage, 300);

  if (fullName) user.fullName = fullName;
  if (fullNameKm !== undefined) user.fullNameKm = fullNameKm;
  if (phone !== undefined) user.phone = phone;
  if (profileImage && isValidSafeUrl(profileImage)) user.profileImage = profileImage;
  saveDatabase(db);
  res.json({ user: toSafeUser(user) });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!verifyPassword(currentPassword, user.passwordHash, user.passwordSalt)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const updated = hashPassword(newPassword);
  user.passwordHash = updated.hash;
  user.passwordSalt = updated.salt;
  saveDatabase(db);
  res.json({ ok: true });
});

// =====================================================================
// FILE UPLOADS (STRICTLY VALIDATED & CONFINED)
// =====================================================================
function detectImageExtension(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

app.post('/api/uploads', requireAuth, (req: AuthRequest, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    return res.status(400).json({ error: 'Only PNG, JPG, and WebP images are allowed.' });
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 2 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image must be 2MB or smaller.' });
  }
  const detected = detectImageExtension(buffer);
  if (!detected) {
    return res.status(400).json({ error: 'Invalid image file content.' });
  }
  const filename = `${crypto.randomUUID()}.${detected}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'Invalid filename.' });
  }
  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({ url: `/api/uploads/${filename}` });
});

app.get('/api/uploads/:filename', (req, res) => {
  const rawName = path.basename(req.params.filename || '');
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(rawName)) {
    return res.status(400).json({ error: 'Invalid file reference.' });
  }
  const resolved = path.resolve(UPLOADS_DIR, rawName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'File not found.' });
  }
  res.sendFile(resolved);
});

// =====================================================================
// DASHBOARD
// =====================================================================
app.get('/api/dashboard', requireAuth, (req: AuthRequest, res) => {
  refreshOverdueStatuses();
  const user = req.user!;
  const totalCopies = db.books.reduce((sum, b) => sum + b.totalQuantity, 0);
  const availableCopies = db.books.reduce((sum, b) => sum + b.availableQuantity, 0);
  const borrowedCopies = db.borrowings
    .filter((b) => b.status === 'borrowed' || b.status === 'overdue')
    .reduce((sum, b) => sum + b.items.reduce((s, i) => s + (i.quantity - i.returnedQuantity), 0), 0);

  const overdueList = db.borrowings.filter((b) => b.status === 'overdue').map(enrichBorrowing);
  const pendingCount = db.borrowings.filter((b) => b.status === 'pending').length;

  // Popular books ranked by borrow count
  const borrowCounts = new Map<number, number>();
  for (const b of db.borrowings) {
    if (b.status === 'rejected') continue;
    for (const item of b.items) {
      borrowCounts.set(item.bookId, (borrowCounts.get(item.bookId) || 0) + item.quantity);
    }
  }
  const popularBooks = [...db.books]
    .map((bk) => ({ ...bk, borrowCount: borrowCounts.get(bk.id) || 0 }))
    .sort((a, b) => (b.borrowCount || 0) - (a.borrowCount || 0))
    .slice(0, 5);

  const isMember = user.role === 'student' || user.role === 'teacher';
  const myBorrowings = isMember
    ? db.borrowings.filter((b) =>
        user.role === 'student'
          ? b.borrowerType === 'student' && b.borrowerId === user.linkedStudentId
          : b.borrowerType === 'teacher' && b.borrowerId === user.linkedTeacherId
      )
    : db.borrowings;

  const recentBorrowings = [...myBorrowings]
    .sort((a, b) => b.id - a.id)
    .slice(0, 6)
    .map(enrichBorrowing);

  // Build monthly borrowing chart (last 6 months blended with live records)
  const monthNames = [
    { en: 'Jul', km: 'កក្កដា' },
    { en: 'Aug', km: 'សីហា' },
    { en: 'Sep', km: 'កញ្ញា' },
    { en: 'Oct', km: 'តុលា' },
    { en: 'Nov', km: 'វិច្ឆិកា' },
    { en: 'Dec', km: 'ធ្នូ' },
  ];
  const baseBorrowed = [42, 58, 64, 53, 72, 0];
  const baseReturned = [39, 54, 60, 49, 68, 0];
  const currentMonthBorrowed = db.borrowings.filter((b) => b.status !== 'rejected').length;
  const currentMonthReturned = db.borrowings.filter((b) => b.status === 'returned').length;

  const monthlyBorrowings = monthNames.map((m, idx) => ({
    month: m.en,
    monthKm: m.km,
    borrowed: idx === 5 ? 38 + currentMonthBorrowed * 2 : baseBorrowed[idx],
    returned: idx === 5 ? 31 + currentMonthReturned * 2 : baseReturned[idx],
  }));

  const recentActivities = [...db.notifications]
    .filter((n) => !isMember || n.targetRole === 'all' || n.targetRole === user.role || n.userId === user.id)
    .slice(0, 6)
    .map((n) => ({
      id: `act-${n.id}`,
      type: n.type,
      textEn: n.messageEn,
      textKm: n.messageKm,
      date: n.createdAt,
    }));

  res.json({
    stats: {
      totalBooks: totalCopies,
      totalTitles: db.books.length,
      availableBooks: availableCopies,
      borrowedBooks: borrowedCopies,
      totalStudents: db.students.length,
      totalTeachers: db.teachers.length,
      overdueBooks: overdueList.length,
      pendingRequests: pendingCount,
      myActiveLoans: myBorrowings.filter((b) => b.status === 'borrowed' || b.status === 'overdue').length,
      myPendingRequests: myBorrowings.filter((b) => b.status === 'pending' || b.status === 'approved').length,
      myReturnedCount: myBorrowings.filter((b) => b.status === 'returned').length,
      myOverdueCount: myBorrowings.filter((b) => b.status === 'overdue').length,
    },
    monthlyBorrowings,
    popularBooks,
    recentBorrowings,
    recentActivities,
    overdueList: isMember ? myBorrowings.filter((b) => b.status === 'overdue').map(enrichBorrowing) : overdueList,
  });
});

// =====================================================================
// CATEGORIES ROUTES
// =====================================================================
app.get('/api/categories', requireAuth, (_req, res) => {
  const result = db.categories.map((cat) => ({
    ...cat,
    bookCount: db.books.filter((b) => b.categoryId === cat.id).length,
  }));
  res.json(result);
});

app.post('/api/categories', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const nameEn = sanitizeText(req.body?.nameEn, 100);
  const nameKm = sanitizeText(req.body?.nameKm, 120) || nameEn;
  const code = sanitizeText(req.body?.code, 16).toUpperCase();
  const description = sanitizeText(req.body?.description, 240);

  if (!nameEn || !code) {
    return res.status(400).json({ error: 'Category name and code are required.' });
  }
  if (db.categories.some((c) => c.code.toUpperCase() === code || c.nameEn.toLowerCase() === nameEn.toLowerCase())) {
    return res.status(409).json({ error: 'Category name or code already exists.' });
  }
  db.counters.categories += 1;
  const created: Category = { id: db.counters.categories, nameEn, nameKm, code, description };
  db.categories.push(created);
  saveDatabase(db);
  res.status(201).json(created);
});

app.put('/api/categories/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const cat = db.categories.find((c) => c.id === id);
  if (!cat) return res.status(404).json({ error: 'Category not found.' });

  const nameEn = sanitizeText(req.body?.nameEn, 100);
  const nameKm = sanitizeText(req.body?.nameKm, 120);
  const code = sanitizeText(req.body?.code, 16).toUpperCase();
  const description = sanitizeText(req.body?.description, 240);

  if (nameEn) cat.nameEn = nameEn;
  if (nameKm) cat.nameKm = nameKm;
  if (code) cat.code = code;
  if (description !== undefined) cat.description = description;
  saveDatabase(db);
  res.json(cat);
});

app.delete('/api/categories/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  if (db.books.some((b) => b.categoryId === id)) {
    return res.status(409).json({ error: 'Cannot delete a category that still contains books.' });
  }
  const idx = db.categories.findIndex((c) => c.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Category not found.' });
  db.categories.splice(idx, 1);
  saveDatabase(db);
  res.json({ ok: true });
});

// =====================================================================
// BOOKS ROUTES
// =====================================================================
app.get('/api/books', requireAuth, (req, res) => {
  const q = sanitizeText(req.query.q, 120).toLowerCase();
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
  const status = sanitizeText(req.query.status, 30);

  let list = [...db.books];
  if (categoryId) list = list.filter((b) => b.categoryId === categoryId);
  if (status && status !== 'all') list = list.filter((b) => b.status === status);
  if (q) {
    list = list.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.titleKm.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.bookCode.toLowerCase().includes(q) ||
        b.shelfLocation.toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => b.id - a.id);
  res.json(list);
});

app.get('/api/books/:id', requireAuth, (req, res) => {
  const book = db.books.find((b) => b.id === Number(req.params.id));
  if (!book) return res.status(404).json({ error: 'Book not found.' });
  res.json(book);
});

app.post('/api/books', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const title = sanitizeText(req.body?.title, 200);
  const titleKm = sanitizeText(req.body?.titleKm, 200) || title;
  const author = sanitizeText(req.body?.author, 150);
  const categoryId = Number(req.body?.categoryId);
  const totalQuantity = Math.max(1, Math.min(999, Number(req.body?.totalQuantity) || 1));
  const isbn = sanitizeText(req.body?.isbn, 40);
  const publisher = sanitizeText(req.body?.publisher, 150);
  const publicationYear = Math.min(2030, Math.max(1900, Number(req.body?.publicationYear) || new Date().getFullYear()));
  const description = sanitizeText(req.body?.description, 1000);
  const shelfLocation = sanitizeText(req.body?.shelfLocation, 50) || 'A-100';
  const coverImage = sanitizeText(req.body?.coverImage, 300);

  if (!title || !author || !db.categories.some((c) => c.id === categoryId)) {
    return res.status(400).json({ error: 'Title, author, and valid category are required.' });
  }
  if (!isValidSafeUrl(coverImage)) {
    return res.status(400).json({ error: 'Invalid cover image URL.' });
  }

  db.counters.books += 1;
  const book: Book = {
    id: db.counters.books,
    bookCode: `KHS-${String(db.counters.books).padStart(4, '0')}`,
    isbn,
    title,
    titleKm,
    author,
    categoryId,
    publisher,
    publicationYear,
    description,
    coverImage,
    coverTheme: db.categories.find((c) => c.id === categoryId)?.code.toLowerCase() || 'general',
    totalQuantity,
    availableQuantity: totalQuantity,
    shelfLocation,
    status: computeBookStatus(totalQuantity, totalQuantity),
    createdAt: new Date().toISOString().slice(0, 10),
  };
  db.books.push(book);
  saveDatabase(db);
  res.status(201).json(book);
});

app.put('/api/books/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const book = db.books.find((b) => b.id === id);
  if (!book) return res.status(404).json({ error: 'Book not found.' });

  const title = sanitizeText(req.body?.title, 200);
  const titleKm = sanitizeText(req.body?.titleKm, 200);
  const author = sanitizeText(req.body?.author, 150);
  const categoryId = req.body?.categoryId ? Number(req.body.categoryId) : book.categoryId;
  const coverImage = req.body?.coverImage !== undefined ? sanitizeText(req.body.coverImage, 300) : book.coverImage;
  if (!isValidSafeUrl(coverImage)) {
    return res.status(400).json({ error: 'Invalid cover image URL.' });
  }

  if (title) book.title = title;
  if (titleKm !== undefined) book.titleKm = titleKm || book.title;
  if (author) book.author = author;
  if (db.categories.some((c) => c.id === categoryId)) book.categoryId = categoryId;
  if (req.body?.isbn !== undefined) book.isbn = sanitizeText(req.body.isbn, 40);
  if (req.body?.publisher !== undefined) book.publisher = sanitizeText(req.body.publisher, 150);
  if (req.body?.publicationYear) book.publicationYear = Math.min(2030, Math.max(1900, Number(req.body.publicationYear)));
  if (req.body?.description !== undefined) book.description = sanitizeText(req.body.description, 1000);
  if (req.body?.shelfLocation !== undefined) book.shelfLocation = sanitizeText(req.body.shelfLocation, 50);
  book.coverImage = coverImage;

  if (req.body?.totalQuantity !== undefined) {
    const newTotal = Math.max(0, Math.min(999, Number(req.body.totalQuantity)));
    const delta = newTotal - book.totalQuantity;
    book.totalQuantity = newTotal;
    book.availableQuantity = Math.max(0, Math.min(newTotal, book.availableQuantity + delta));
  }
  const explicitStatus = req.body?.status === 'archived' ? 'archived' : undefined;
  book.status = computeBookStatus(book.availableQuantity, book.totalQuantity, explicitStatus);

  saveDatabase(db);
  res.json(book);
});

app.delete('/api/books/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const activeLoan = db.borrowings.some(
    (b) =>
      (b.status === 'borrowed' || b.status === 'overdue' || b.status === 'approved') &&
      b.items.some((i) => i.bookId === id)
  );
  if (activeLoan) {
    return res.status(409).json({ error: 'Cannot delete a book with active or approved borrowings.' });
  }
  const idx = db.books.findIndex((b) => b.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Book not found.' });
  db.books.splice(idx, 1);
  saveDatabase(db);
  res.json({ ok: true });
});

// =====================================================================
// STUDENTS ROUTES
// =====================================================================
app.get('/api/students', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const q = sanitizeText(req.query.q, 120).toLowerCase();
  let list = [...db.students];
  if (q) {
    list = list.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.fullNameKm.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.grade.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => b.id - a.id);
  res.json(list);
});

app.get('/api/students/:id/history', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const history = db.borrowings
    .filter((b) => b.borrowerType === 'student' && b.borrowerId === id)
    .sort((a, b) => b.id - a.id)
    .map(enrichBorrowing);
  res.json(history);
});

app.post('/api/students', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const fullName = sanitizeText(req.body?.fullName, 120);
  const fullNameKm = sanitizeText(req.body?.fullNameKm, 120) || fullName;
  const grade = sanitizeText(req.body?.grade, 20);
  const className = sanitizeText(req.body?.className, 20);
  const email = sanitizeText(req.body?.email, 120);
  const profileImage = sanitizeText(req.body?.profileImage, 300);

  if (!fullName || !grade || !className) {
    return res.status(400).json({ error: 'Full name, grade, and class are required.' });
  }
  if (email && !isValidEmail(email)) {
    return res.status(400).json({ error: 'Invalid email address.' });
  }
  if (!isValidSafeUrl(profileImage)) {
    return res.status(400).json({ error: 'Invalid profile image URL.' });
  }

  db.counters.students += 1;
  const student: Student = {
    id: db.counters.students,
    studentCode: `STU-2026-${String(db.counters.students).padStart(3, '0')}`,
    fullName,
    fullNameKm,
    gender: req.body?.gender === 'female' ? 'female' : req.body?.gender === 'other' ? 'other' : 'male',
    dateOfBirth: sanitizeText(req.body?.dateOfBirth, 20) || '2010-01-01',
    grade,
    className,
    phone: sanitizeText(req.body?.phone, 30),
    email,
    address: sanitizeText(req.body?.address, 240),
    profileImage,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  db.students.push(student);
  saveDatabase(db);
  res.status(201).json(student);
});

app.put('/api/students/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const student = db.students.find((s) => s.id === id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });

  const fullName = sanitizeText(req.body?.fullName, 120);
  const email = sanitizeText(req.body?.email, 120);
  const profileImage = req.body?.profileImage !== undefined ? sanitizeText(req.body.profileImage, 300) : student.profileImage;
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Invalid email address.' });
  if (!isValidSafeUrl(profileImage || '')) return res.status(400).json({ error: 'Invalid image URL.' });

  if (fullName) student.fullName = fullName;
  if (req.body?.fullNameKm !== undefined) student.fullNameKm = sanitizeText(req.body.fullNameKm, 120);
  if (req.body?.gender) student.gender = req.body.gender === 'female' ? 'female' : req.body.gender === 'other' ? 'other' : 'male';
  if (req.body?.dateOfBirth) student.dateOfBirth = sanitizeText(req.body.dateOfBirth, 20);
  if (req.body?.grade) student.grade = sanitizeText(req.body.grade, 20);
  if (req.body?.className) student.className = sanitizeText(req.body.className, 20);
  if (req.body?.phone !== undefined) student.phone = sanitizeText(req.body.phone, 30);
  if (req.body?.email !== undefined) student.email = email;
  if (req.body?.address !== undefined) student.address = sanitizeText(req.body.address, 240);
  student.profileImage = profileImage;

  saveDatabase(db);
  res.json(student);
});

app.delete('/api/students/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const hasActive = db.borrowings.some(
    (b) => b.borrowerType === 'student' && b.borrowerId === id && (b.status === 'borrowed' || b.status === 'overdue')
  );
  if (hasActive) {
    return res.status(409).json({ error: 'Student has active borrowed books and cannot be deleted.' });
  }
  const idx = db.students.findIndex((s) => s.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Student not found.' });
  db.students.splice(idx, 1);
  saveDatabase(db);
  res.json({ ok: true });
});

// =====================================================================
// TEACHERS ROUTES
// =====================================================================
app.get('/api/teachers', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const q = sanitizeText(req.query.q, 120).toLowerCase();
  let list = [...db.teachers];
  if (q) {
    list = list.filter(
      (t) =>
        t.fullName.toLowerCase().includes(q) ||
        t.fullNameKm.toLowerCase().includes(q) ||
        t.teacherCode.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => b.id - a.id);
  res.json(list);
});

app.get('/api/teachers/:id/history', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const history = db.borrowings
    .filter((b) => b.borrowerType === 'teacher' && b.borrowerId === id)
    .sort((a, b) => b.id - a.id)
    .map(enrichBorrowing);
  res.json(history);
});

app.post('/api/teachers', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const fullName = sanitizeText(req.body?.fullName, 120);
  const fullNameKm = sanitizeText(req.body?.fullNameKm, 120) || fullName;
  const department = sanitizeText(req.body?.department, 100);
  const email = sanitizeText(req.body?.email, 120);
  const profileImage = sanitizeText(req.body?.profileImage, 300);

  if (!fullName || !department) {
    return res.status(400).json({ error: 'Full name and department are required.' });
  }
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Invalid email address.' });
  if (!isValidSafeUrl(profileImage)) return res.status(400).json({ error: 'Invalid image URL.' });

  db.counters.teachers += 1;
  const teacher: Teacher = {
    id: db.counters.teachers,
    teacherCode: `TCH-2026-${String(db.counters.teachers).padStart(3, '0')}`,
    fullName,
    fullNameKm,
    gender: req.body?.gender === 'female' ? 'female' : req.body?.gender === 'other' ? 'other' : 'male',
    department,
    phone: sanitizeText(req.body?.phone, 30),
    email,
    profileImage,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  db.teachers.push(teacher);
  saveDatabase(db);
  res.status(201).json(teacher);
});

app.put('/api/teachers/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const teacher = db.teachers.find((t) => t.id === id);
  if (!teacher) return res.status(404).json({ error: 'Teacher not found.' });

  const fullName = sanitizeText(req.body?.fullName, 120);
  const email = sanitizeText(req.body?.email, 120);
  const profileImage = req.body?.profileImage !== undefined ? sanitizeText(req.body.profileImage, 300) : teacher.profileImage;
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Invalid email address.' });
  if (!isValidSafeUrl(profileImage || '')) return res.status(400).json({ error: 'Invalid image URL.' });

  if (fullName) teacher.fullName = fullName;
  if (req.body?.fullNameKm !== undefined) teacher.fullNameKm = sanitizeText(req.body.fullNameKm, 120);
  if (req.body?.gender) teacher.gender = req.body.gender === 'female' ? 'female' : req.body.gender === 'other' ? 'other' : 'male';
  if (req.body?.department) teacher.department = sanitizeText(req.body.department, 100);
  if (req.body?.phone !== undefined) teacher.phone = sanitizeText(req.body.phone, 30);
  if (req.body?.email !== undefined) teacher.email = email;
  teacher.profileImage = profileImage;

  saveDatabase(db);
  res.json(teacher);
});

app.delete('/api/teachers/:id', requireAuth, requireRoles('admin', 'librarian'), (req, res) => {
  const id = Number(req.params.id);
  const hasActive = db.borrowings.some(
    (b) => b.borrowerType === 'teacher' && b.borrowerId === id && (b.status === 'borrowed' || b.status === 'overdue')
  );
  if (hasActive) {
    return res.status(409).json({ error: 'Teacher has active borrowed books and cannot be deleted.' });
  }
  const idx = db.teachers.findIndex((t) => t.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Teacher not found.' });
  db.teachers.splice(idx, 1);
  saveDatabase(db);
  res.json({ ok: true });
});

// =====================================================================
// BORROWINGS ROUTES
// =====================================================================
app.get('/api/borrowings', requireAuth, (req: AuthRequest, res) => {
  refreshOverdueStatuses();
  const user = req.user!;
  const status = sanitizeText(req.query.status, 30);
  const q = sanitizeText(req.query.q, 120).toLowerCase();

  let list = db.borrowings.map(enrichBorrowing);
  if (user.role === 'student') {
    list = list.filter((b) => b.borrowerType === 'student' && b.borrowerId === user.linkedStudentId);
  } else if (user.role === 'teacher') {
    list = list.filter((b) => b.borrowerType === 'teacher' && b.borrowerId === user.linkedTeacherId);
  }

  if (status && status !== 'all') {
    list = list.filter((b) => b.status === status);
  }
  if (q) {
    list = list.filter(
      (b) =>
        b.borrowCode.toLowerCase().includes(q) ||
        (b.borrowerName || '').toLowerCase().includes(q) ||
        (b.borrowerNameKm || '').toLowerCase().includes(q) ||
        b.items.some((i) => (i.bookTitle || '').toLowerCase().includes(q) || (i.bookTitleKm || '').toLowerCase().includes(q))
    );
  }
  list.sort((a, b) => b.id - a.id);
  res.json(list);
});

app.post('/api/borrowings', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  const isStaff = user.role === 'admin' || user.role === 'librarian';

  const borrowerType: 'student' | 'teacher' = isStaff
    ? req.body?.borrowerType === 'teacher'
      ? 'teacher'
      : 'student'
    : user.role === 'teacher'
    ? 'teacher'
    : 'student';

  const borrowerId = isStaff
    ? Number(req.body?.borrowerId)
    : user.role === 'teacher'
    ? Number(user.linkedTeacherId)
    : Number(user.linkedStudentId);

  const borrower =
    borrowerType === 'student'
      ? db.students.find((s) => s.id === borrowerId)
      : db.teachers.find((t) => t.id === borrowerId);

  if (!borrower) {
    return res.status(400).json({ error: 'Valid student or teacher borrower is required.' });
  }

  const rawItems: Array<{ bookId: number; quantity: number }> = Array.isArray(req.body?.items)
    ? req.body.items
    : [];
  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Select at least one book to borrow.' });
  }

  const normalizedItems: Array<{ bookId: number; quantity: number; returnedQuantity: number }> = [];
  for (const raw of rawItems) {
    const bookId = Number(raw.bookId);
    const qty = Math.max(1, Math.min(5, Number(raw.quantity) || 1));
    const bk = db.books.find((x) => x.id === bookId);
    if (!bk) return res.status(404).json({ error: 'Selected book was not found.' });
    if (bk.availableQuantity < qty) {
      return res.status(409).json({ error: `Not enough available copies for "${bk.title}".` });
    }
    normalizedItems.push({ bookId, quantity: qty, returnedQuantity: 0 });
  }

  const defaultDays =
    borrowerType === 'teacher' ? db.settings.defaultLoanDaysTeacher : db.settings.defaultLoanDaysStudent;
  const borrowDate = isValidDateString(req.body?.borrowDate) ? req.body.borrowDate : formatDateOffset(0);
  const dueDate = isValidDateString(req.body?.dueDate) ? req.body.dueDate : formatDateOffset(defaultDays);
  const status: BorrowStatus = isStaff && req.body?.issueImmediately ? 'borrowed' : 'pending';

  if (status === 'borrowed') {
    for (const item of normalizedItems) {
      const bk = db.books.find((x) => x.id === item.bookId)!;
      bk.availableQuantity -= item.quantity;
      bk.status = computeBookStatus(bk.availableQuantity, bk.totalQuantity, bk.status === 'archived' ? 'archived' : undefined);
    }
  }

  db.counters.borrowings += 1;
  const record: Borrowing = {
    id: db.counters.borrowings,
    borrowCode: `BRW-2026-${String(db.counters.borrowings).padStart(3, '0')}`,
    borrowerType,
    borrowerId,
    requestedByUserId: user.id,
    approvedByUserId: status === 'borrowed' ? user.id : null,
    borrowDate,
    dueDate,
    status,
    notes: sanitizeText(req.body?.notes, 240),
    items: normalizedItems,
    createdAt: formatDateOffset(0),
  };
  db.borrowings.push(record);

  pushNotification({
    userId: null,
    targetRole: 'librarian',
    type: 'request_submitted',
    titleEn: status === 'borrowed' ? 'Book loan recorded' : 'New borrowing request submitted',
    titleKm: status === 'borrowed' ? 'បានកត់ត្រាការខ្ចីសៀវភៅ' : 'មានសំណើខ្ចីសៀវភៅថ្មី',
    messageEn: `${borrower.fullName} (${record.borrowCode}) — ${normalizedItems.length} title(s).`,
    messageKm: `${borrower.fullNameKm || borrower.fullName} (${record.borrowCode}) — ចំនួន ${normalizedItems.length} ចំណងជើង។`,
  });

  saveDatabase(db);
  res.status(201).json(enrichBorrowing(record));
});

app.post('/api/borrowings/:id/approve', requireAuth, requireRoles('admin', 'librarian'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const record = db.borrowings.find((b) => b.id === id);
  if (!record) return res.status(404).json({ error: 'Borrowing record not found.' });
  if (record.status !== 'pending' && record.status !== 'approved') {
    return res.status(400).json({ error: 'Only pending or approved requests can be issued.' });
  }

  const issueNow = Boolean(req.body?.issueNow);
  if (issueNow || record.status === 'approved') {
    // Check stock and decrement atomically
    for (const item of record.items) {
      const bk = db.books.find((x) => x.id === item.bookId);
      if (!bk || bk.availableQuantity < item.quantity) {
        return res.status(409).json({
          error: `Insufficient stock for "${bk?.title || 'book'}".`,
        });
      }
    }
    for (const item of record.items) {
      const bk = db.books.find((x) => x.id === item.bookId)!;
      bk.availableQuantity -= item.quantity;
      bk.status = computeBookStatus(bk.availableQuantity, bk.totalQuantity, bk.status === 'archived' ? 'archived' : undefined);
    }
    record.status = 'borrowed';
  } else {
    record.status = 'approved';
  }
  record.approvedByUserId = req.user!.id;

  pushNotification({
    userId: record.requestedByUserId,
    targetRole: record.borrowerType,
    type: 'request_approved',
    titleEn: record.status === 'borrowed' ? 'Book checked out' : 'Borrowing request approved',
    titleKm: record.status === 'borrowed' ? 'បានប្រគល់សៀវភៅរួចរាល់' : 'សំណើខ្ចីសៀវភៅត្រូវបានអនុម័ត',
    messageEn: `Request ${record.borrowCode} is now ${record.status}.`,
    messageKm: `សំណើខ្ចីលេខ ${record.borrowCode} ត្រូវបាន${record.status === 'borrowed' ? 'ប្រគល់សៀវភៅ' : 'អនុម័ត'}។`,
  });

  saveDatabase(db);
  res.json(enrichBorrowing(record));
});

app.post('/api/borrowings/:id/reject', requireAuth, requireRoles('admin', 'librarian'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const record = db.borrowings.find((b) => b.id === id);
  if (!record) return res.status(404).json({ error: 'Borrowing record not found.' });
  if (record.status !== 'pending' && record.status !== 'approved') {
    return res.status(400).json({ error: 'Only pending or approved requests can be rejected.' });
  }
  record.status = 'rejected';
  record.approvedByUserId = req.user!.id;
  if (req.body?.reason) {
    record.notes = sanitizeText(req.body.reason, 240);
  }

  pushNotification({
    userId: record.requestedByUserId,
    targetRole: record.borrowerType,
    type: 'request_rejected',
    titleEn: 'Borrowing request rejected',
    titleKm: 'សំណើខ្ចីសៀវភៅត្រូវបានបដិសេធ',
    messageEn: `Request ${record.borrowCode} was rejected.${record.notes ? ` Reason: ${record.notes}` : ''}`,
    messageKm: `សំណើខ្ចីលេខ ${record.borrowCode} ត្រូវបានបដិសេធ។`,
  });

  saveDatabase(db);
  res.json(enrichBorrowing(record));
});

// =====================================================================
// RETURNS ROUTES
// =====================================================================
app.get('/api/returns', requireAuth, requireRoles('admin', 'librarian'), (_req, res) => {
  const list = db.returns
    .map((r) => {
      const brw = db.borrowings.find((b) => b.id === r.borrowingId);
      const enriched = brw ? enrichBorrowing(brw) : undefined;
      const processor = db.users.find((u) => u.id === r.processedByUserId);
      return {
        ...r,
        borrowCode: enriched?.borrowCode || '',
        borrowerName: enriched?.borrowerName || '',
        borrowerNameKm: enriched?.borrowerNameKm || '',
        borrowerType: enriched?.borrowerType,
        items: enriched?.items || [],
        processedByName: processor?.fullName || 'Librarian',
      };
    })
    .sort((a, b) => b.id - a.id);
  res.json(list);
});

app.post('/api/returns', requireAuth, requireRoles('admin', 'librarian'), (req: AuthRequest, res) => {
  const borrowingId = Number(req.body?.borrowingId);
  const record = db.borrowings.find((b) => b.id === borrowingId);
  if (!record) return res.status(404).json({ error: 'Borrowing record not found.' });
  if (record.status !== 'borrowed' && record.status !== 'overdue') {
    return res.status(400).json({ error: 'Only borrowed or overdue records can be returned.' });
  }

  const returnDate = isValidDateString(req.body?.returnDate) ? req.body.returnDate : formatDateOffset(0);
  const due = new Date(`${record.dueDate}T00:00:00Z`).getTime();
  const ret = new Date(`${returnDate}T00:00:00Z`).getTime();
  const overdueDays = Math.max(0, Math.floor((ret - due) / (1000 * 60 * 60 * 24)));
  const conditionNote: ReturnRecord['conditionNote'] =
    req.body?.conditionNote === 'fair' ||
    req.body?.conditionNote === 'damaged' ||
    req.body?.conditionNote === 'lost'
      ? req.body.conditionNote
      : 'good';

  for (const item of record.items) {
    const remaining = item.quantity - item.returnedQuantity;
    if (remaining > 0) {
      item.returnedQuantity = item.quantity;
      if (conditionNote !== 'lost') {
        const bk = db.books.find((x) => x.id === item.bookId);
        if (bk) {
          bk.availableQuantity = Math.min(bk.totalQuantity, bk.availableQuantity + remaining);
          bk.status = computeBookStatus(bk.availableQuantity, bk.totalQuantity, bk.status === 'archived' ? 'archived' : undefined);
        }
      }
    }
  }
  record.status = 'returned';

  db.counters.returns += 1;
  const retRecord: ReturnRecord = {
    id: db.counters.returns,
    borrowingId,
    processedByUserId: req.user!.id,
    returnDate,
    overdueDays,
    conditionNote,
    remarks: sanitizeText(req.body?.remarks, 240),
    createdAt: formatDateOffset(0),
  };
  db.returns.push(retRecord);

  const enriched = enrichBorrowing(record);
  pushNotification({
    userId: record.requestedByUserId,
    targetRole: 'all',
    type: 'book_returned',
    titleEn: 'Book returned successfully',
    titleKm: 'បានសងសៀវភៅដោយជោគជ័យ',
    messageEn: `${enriched.borrowerName} returned ${record.borrowCode}${overdueDays > 0 ? ` (${overdueDays} days late)` : ' on time'}.`,
    messageKm: `${enriched.borrowerNameKm || enriched.borrowerName} បានសងសៀវភៅ ${record.borrowCode}${overdueDays > 0 ? ` (យឺត ${overdueDays} ថ្ងៃ)` : ' ទាន់ពេល'}។`,
  });

  saveDatabase(db);
  res.status(201).json(retRecord);
});

// =====================================================================
// NOTIFICATIONS ROUTES
// =====================================================================
app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  const isStaff = user.role === 'admin' || user.role === 'librarian';
  const list = db.notifications
    .filter((n) => {
      if (isStaff) return true;
      return n.userId === user.id || n.targetRole === 'all' || n.targetRole === user.role;
    })
    .slice(0, 40);
  res.json(list);
});

app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
  const n = db.notifications.find((x) => x.id === Number(req.params.id));
  if (n) {
    n.isRead = true;
    saveDatabase(db);
  }
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (_req, res) => {
  for (const n of db.notifications) n.isRead = true;
  saveDatabase(db);
  res.json({ ok: true });
});

// =====================================================================
// USERS MANAGEMENT (ADMIN ONLY)
// =====================================================================
app.get('/api/users', requireAuth, requireRoles('admin'), (_req, res) => {
  res.json(db.users.map(toSafeUser));
});

app.post('/api/users', requireAuth, requireRoles('admin'), (req, res) => {
  const username = sanitizeText(req.body?.username, 60).toLowerCase();
  const fullName = sanitizeText(req.body?.fullName, 120);
  const fullNameKm = sanitizeText(req.body?.fullNameKm, 120);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role: UserRole =
    req.body?.role === 'admin' ||
    req.body?.role === 'librarian' ||
    req.body?.role === 'teacher'
      ? req.body.role
      : 'student';

  if (!username || !fullName || !isValidEmail(email) || password.length < 6) {
    return res.status(400).json({ error: 'Username, full name, valid email, and password (6+ chars) are required.' });
  }
  if (db.users.some((u) => u.username.toLowerCase() === username || u.email.toLowerCase() === email)) {
    return res.status(409).json({ error: 'Username or email already exists.' });
  }
  const { hash, salt } = hashPassword(password);
  db.counters.users += 1;
  const created: StoredUser = {
    id: db.counters.users,
    username,
    fullName,
    fullNameKm,
    email,
    passwordHash: hash,
    passwordSalt: salt,
    role,
    phone: sanitizeText(req.body?.phone, 30),
    linkedStudentId: req.body?.linkedStudentId ? Number(req.body.linkedStudentId) : null,
    linkedTeacherId: req.body?.linkedTeacherId ? Number(req.body.linkedTeacherId) : null,
    status: 'active',
    createdAt: formatDateOffset(0),
  };
  db.users.push(created);
  saveDatabase(db);
  res.status(201).json(toSafeUser(created));
});

app.put('/api/users/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const user = db.users.find((u) => u.id === id);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  if (req.body?.fullName) user.fullName = sanitizeText(req.body.fullName, 120);
  if (req.body?.fullNameKm !== undefined) user.fullNameKm = sanitizeText(req.body.fullNameKm, 120);
  if (req.body?.phone !== undefined) user.phone = sanitizeText(req.body.phone, 30);
  if (req.body?.role && ['admin', 'librarian', 'student', 'teacher'].includes(req.body.role)) {
    user.role = req.body.role as UserRole;
  }
  if (req.body?.status === 'active' || req.body?.status === 'inactive') {
    if (user.id === req.user!.id && req.body.status === 'inactive') {
      return res.status(400).json({ error: 'You cannot deactivate your own account.' });
    }
    user.status = req.body.status;
  }
  if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
    const updated = hashPassword(req.body.newPassword);
    user.passwordHash = updated.hash;
    user.passwordSalt = updated.salt;
  }
  saveDatabase(db);
  res.json(toSafeUser(user));
});

app.delete('/api/users/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.id) {
    return res.status(400).json({ error: 'You cannot delete your own account.' });
  }
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) return res.status(404).json({ error: 'User not found.' });
  db.users.splice(idx, 1);
  saveDatabase(db);
  res.json({ ok: true });
});

// =====================================================================
// REPORTS & SETTINGS & SQL EXPORT
// =====================================================================
app.get('/api/reports', requireAuth, requireRoles('admin', 'librarian'), (_req, res) => {
  refreshOverdueStatuses();
  const totalCopies = db.books.reduce((s, b) => s + b.totalQuantity, 0);
  const availableCopies = db.books.reduce((s, b) => s + b.availableQuantity, 0);
  const enrichedBorrowings = db.borrowings.map(enrichBorrowing).sort((a, b) => b.id - a.id);

  const categoryBreakdown = db.categories.map((cat) => {
    const booksInCat = db.books.filter((b) => b.categoryId === cat.id);
    const bookIds = new Set(booksInCat.map((b) => b.id));
    const borrowedTimes = db.borrowings
      .filter((b) => b.status !== 'rejected')
      .reduce(
        (sum, b) =>
          sum + b.items.filter((i) => bookIds.has(i.bookId)).reduce((s, i) => s + i.quantity, 0),
        0
      );
    return {
      categoryId: cat.id,
      nameEn: cat.nameEn,
      nameKm: cat.nameKm,
      titles: booksInCat.length,
      totalCopies: booksInCat.reduce((s, b) => s + b.totalQuantity, 0),
      availableCopies: booksInCat.reduce((s, b) => s + b.availableQuantity, 0),
      borrowedTimes,
    };
  });

  const studentActivity = db.students.map((stu) => {
    const loans = db.borrowings.filter((b) => b.borrowerType === 'student' && b.borrowerId === stu.id);
    return {
      id: stu.id,
      code: stu.studentCode,
      fullName: stu.fullName,
      fullNameKm: stu.fullNameKm,
      grade: stu.grade,
      className: stu.className,
      totalLoans: loans.length,
      activeLoans: loans.filter((b) => b.status === 'borrowed' || b.status === 'overdue').length,
      overdueLoans: loans.filter((b) => b.status === 'overdue').length,
    };
  });

  const teacherActivity = db.teachers.map((tch) => {
    const loans = db.borrowings.filter((b) => b.borrowerType === 'teacher' && b.borrowerId === tch.id);
    return {
      id: tch.id,
      code: tch.teacherCode,
      fullName: tch.fullName,
      fullNameKm: tch.fullNameKm,
      department: tch.department,
      totalLoans: loans.length,
      activeLoans: loans.filter((b) => b.status === 'borrowed' || b.status === 'overdue').length,
      overdueLoans: loans.filter((b) => b.status === 'overdue').length,
    };
  });

  const monthlyStats = [
    { month: 'Jul', monthKm: 'កក្កដា', borrowed: 42, returned: 39, overdue: 2 },
    { month: 'Aug', monthKm: 'សីហា', borrowed: 58, returned: 54, overdue: 3 },
    { month: 'Sep', monthKm: 'កញ្ញា', borrowed: 64, returned: 60, overdue: 1 },
    { month: 'Oct', monthKm: 'តុលា', borrowed: 53, returned: 49, overdue: 4 },
    { month: 'Nov', monthKm: 'វិច្ឆិកា', borrowed: 72, returned: 68, overdue: 2 },
    {
      month: 'Dec',
      monthKm: 'ធ្នូ',
      borrowed: 38 + db.borrowings.filter((b) => b.status !== 'rejected').length * 2,
      returned: 31 + db.borrowings.filter((b) => b.status === 'returned').length * 2,
      overdue: db.borrowings.filter((b) => b.status === 'overdue').length,
    },
  ];

  const returnRecords = db.returns
    .map((r) => {
      const brw = enrichedBorrowings.find((b) => b.id === r.borrowingId);
      const processor = db.users.find((u) => u.id === r.processedByUserId);
      return {
        ...r,
        borrowCode: brw?.borrowCode || '',
        borrowerName: brw?.borrowerName || '',
        borrowerNameKm: brw?.borrowerNameKm || '',
        borrowerType: brw?.borrowerType,
        processedByName: processor?.fullName || 'Librarian',
        items: brw?.items || [],
      };
    })
    .sort((a, b) => b.id - a.id);

  res.json({
    summary: {
      totalTitles: db.books.length,
      totalCopies,
      availableCopies,
      totalBorrowings: db.borrowings.length,
      activeBorrowings: db.borrowings.filter((b) => b.status === 'borrowed' || b.status === 'overdue').length,
      returnedCount: db.borrowings.filter((b) => b.status === 'returned').length,
      overdueCount: db.borrowings.filter((b) => b.status === 'overdue').length,
      pendingCount: db.borrowings.filter((b) => b.status === 'pending').length,
    },
    categoryBreakdown,
    monthlyStats,
    studentActivity,
    teacherActivity,
    overdueRecords: enrichedBorrowings.filter((b) => b.status === 'overdue'),
    returnRecords,
    books: db.books,
    borrowings: enrichedBorrowings,
  });
});

app.get('/api/settings', requireAuth, (_req, res) => {
  res.json(db.settings);
});

app.put('/api/settings', requireAuth, requireRoles('admin'), (req, res) => {
  const s = db.settings;
  if (req.body?.schoolNameEn) s.schoolNameEn = sanitizeText(req.body.schoolNameEn, 120);
  if (req.body?.schoolNameKm) s.schoolNameKm = sanitizeText(req.body.schoolNameKm, 120);
  if (req.body?.libraryNameEn) s.libraryNameEn = sanitizeText(req.body.libraryNameEn, 140);
  if (req.body?.libraryNameKm) s.libraryNameKm = sanitizeText(req.body.libraryNameKm, 140);
  if (req.body?.defaultLoanDaysStudent) s.defaultLoanDaysStudent = Math.max(1, Math.min(60, Number(req.body.defaultLoanDaysStudent)));
  if (req.body?.defaultLoanDaysTeacher) s.defaultLoanDaysTeacher = Math.max(1, Math.min(90, Number(req.body.defaultLoanDaysTeacher)));
  if (req.body?.maxBooksStudent) s.maxBooksStudent = Math.max(1, Math.min(15, Number(req.body.maxBooksStudent)));
  if (req.body?.maxBooksTeacher) s.maxBooksTeacher = Math.max(1, Math.min(30, Number(req.body.maxBooksTeacher)));
  if (req.body?.academicYear) s.academicYear = sanitizeText(req.body.academicYear, 30);
  if (req.body?.schoolAddress !== undefined) s.schoolAddress = sanitizeText(req.body.schoolAddress, 240);
  if (req.body?.schoolPhone !== undefined) s.schoolPhone = sanitizeText(req.body.schoolPhone, 40);
  if (req.body?.schoolEmail !== undefined) s.schoolEmail = sanitizeText(req.body.schoolEmail, 120);
  saveDatabase(db);
  res.json(s);
});

app.get('/api/database/sql', requireAuth, requireRoles('admin'), (_req, res) => {
  if (!fs.existsSync(SQL_FILE)) {
    return res.status(404).json({ error: 'SQL schema file not found.' });
  }
  const content = fs.readFileSync(SQL_FILE, 'utf-8');
  res.json({ filename: 'khnar_library.sql', content });
});

// =====================================================================
// VITE DEV / STATIC PRODUCTION SERVING
// =====================================================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use('/src/assets', express.static(path.resolve(distDir, 'src/assets')));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Khnar High School Library server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
