export type UserRole = 'admin' | 'librarian' | 'student' | 'teacher';
export type Language = 'en' | 'km';
export type BorrowStatus = 'pending' | 'approved' | 'borrowed' | 'returned' | 'overdue' | 'rejected';
export type BookStatus = 'available' | 'low_stock' | 'out_of_stock' | 'archived';
export type Gender = 'male' | 'female' | 'other';

export interface SafeUser {
  id: number;
  username: string;
  fullName: string;
  fullNameKm?: string;
  email: string;
  role: UserRole;
  phone?: string;
  profileImage?: string;
  linkedStudentId?: number | null;
  linkedTeacherId?: number | null;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface Category {
  id: number;
  nameEn: string;
  nameKm: string;
  code: string;
  description?: string;
  bookCount?: number;
}

export interface Book {
  id: number;
  bookCode: string;
  isbn: string;
  title: string;
  titleKm: string;
  author: string;
  categoryId: number;
  publisher: string;
  publicationYear: number;
  description: string;
  coverImage: string;
  coverTheme?: string;
  totalQuantity: number;
  availableQuantity: number;
  shelfLocation: string;
  status: BookStatus;
  borrowCount?: number;
  createdAt: string;
}

export interface Student {
  id: number;
  studentCode: string;
  fullName: string;
  fullNameKm: string;
  gender: Gender;
  dateOfBirth: string;
  grade: string;
  className: string;
  phone: string;
  email: string;
  address: string;
  profileImage?: string;
  createdAt: string;
}

export interface Teacher {
  id: number;
  teacherCode: string;
  fullName: string;
  fullNameKm: string;
  gender: Gender;
  department: string;
  phone: string;
  email: string;
  profileImage?: string;
  createdAt: string;
}

export interface BorrowingItem {
  bookId: number;
  quantity: number;
  returnedQuantity: number;
  bookTitle?: string;
  bookTitleKm?: string;
  bookCode?: string;
  coverImage?: string;
}

export interface Borrowing {
  id: number;
  borrowCode: string;
  borrowerType: 'student' | 'teacher';
  borrowerId: number;
  borrowerName?: string;
  borrowerNameKm?: string;
  borrowerCode?: string;
  requestedByUserId: number | null;
  approvedByUserId: number | null;
  borrowDate: string;
  dueDate: string;
  status: BorrowStatus;
  notes?: string;
  items: BorrowingItem[];
  overdueDays?: number;
  createdAt: string;
}

export interface ReturnRecord {
  id: number;
  borrowingId: number;
  borrowCode?: string;
  borrowerName?: string;
  borrowerNameKm?: string;
  borrowerType?: 'student' | 'teacher';
  processedByUserId: number | null;
  processedByName?: string;
  returnDate: string;
  overdueDays: number;
  conditionNote: 'good' | 'fair' | 'damaged' | 'lost';
  remarks?: string;
  items?: BorrowingItem[];
  createdAt: string;
}

export interface AppNotification {
  id: number;
  userId: number | null;
  targetRole: 'all' | UserRole;
  type:
    | 'request_submitted'
    | 'request_approved'
    | 'request_rejected'
    | 'due_soon'
    | 'overdue'
    | 'book_returned'
    | 'system';
  titleEn: string;
  titleKm: string;
  messageEn: string;
  messageKm: string;
  isRead: boolean;
  createdAt: string;
}

export interface LibrarySettings {
  schoolNameEn: string;
  schoolNameKm: string;
  libraryNameEn: string;
  libraryNameKm: string;
  defaultLoanDaysStudent: number;
  defaultLoanDaysTeacher: number;
  maxBooksStudent: number;
  maxBooksTeacher: number;
  academicYear: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolEmail: string;
}

export interface DashboardData {
  stats: {
    totalBooks: number;
    totalTitles: number;
    availableBooks: number;
    borrowedBooks: number;
    totalStudents: number;
    totalTeachers: number;
    overdueBooks: number;
    pendingRequests: number;
    myActiveLoans?: number;
    myPendingRequests?: number;
    myReturnedCount?: number;
    myOverdueCount?: number;
  };
  monthlyBorrowings: Array<{
    month: string;
    monthKm: string;
    borrowed: number;
    returned: number;
  }>;
  popularBooks: Book[];
  recentBorrowings: Borrowing[];
  recentActivities: Array<{
    id: string;
    type: string;
    textEn: string;
    textKm: string;
    date: string;
  }>;
  overdueList: Borrowing[];
}

export interface ReportsData {
  summary: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    totalBorrowings: number;
    activeBorrowings: number;
    returnedCount: number;
    overdueCount: number;
    pendingCount: number;
  };
  categoryBreakdown: Array<{
    categoryId: number;
    nameEn: string;
    nameKm: string;
    titles: number;
    totalCopies: number;
    availableCopies: number;
    borrowedTimes: number;
  }>;
  monthlyStats: Array<{
    month: string;
    monthKm: string;
    borrowed: number;
    returned: number;
    overdue: number;
  }>;
  studentActivity: Array<{
    id: number;
    code: string;
    fullName: string;
    fullNameKm: string;
    grade: string;
    className: string;
    totalLoans: number;
    activeLoans: number;
    overdueLoans: number;
  }>;
  teacherActivity: Array<{
    id: number;
    code: string;
    fullName: string;
    fullNameKm: string;
    department: string;
    totalLoans: number;
    activeLoans: number;
    overdueLoans: number;
  }>;
  overdueRecords: Borrowing[];
  returnRecords: ReturnRecord[];
  books: Book[];
  borrowings: Borrowing[];
}
