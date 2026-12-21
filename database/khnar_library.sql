-- =====================================================================
-- KHNAR HIGH SCHOOL LIBRARY MANAGEMENT SYSTEM (វិទ្យាល័យ ខ្នារ)
-- Database: khnar_library
-- Compatible with MySQL 8.0+ / MariaDB 10.4+ (XAMPP / phpMyAdmin)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `khnar_library`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `khnar_library`;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `notifications`;
DROP TABLE IF EXISTS `returns`;
DROP TABLE IF EXISTS `borrowing_details`;
DROP TABLE IF EXISTS `borrowings`;
DROP TABLE IF EXISTS `books`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `students`;
DROP TABLE IF EXISTS `teachers`;
DROP TABLE IF EXISTS `settings`;
DROP TABLE IF EXISTS `users`;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- 1. USERS TABLE (Authentication & Role-Based Access Control)
-- ---------------------------------------------------------------------
CREATE TABLE `users` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(60) NOT NULL UNIQUE,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(120) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'librarian', 'student', 'teacher') NOT NULL DEFAULT 'student',
  `phone` VARCHAR(30) DEFAULT NULL,
  `profile_image` VARCHAR(255) DEFAULT NULL,
  `linked_student_id` INT UNSIGNED DEFAULT NULL,
  `linked_teacher_id` INT UNSIGNED DEFAULT NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. CATEGORIES TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `categories` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name_en` VARCHAR(100) NOT NULL UNIQUE,
  `name_km` VARCHAR(120) NOT NULL,
  `code` VARCHAR(20) NOT NULL UNIQUE,
  `description` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. BOOKS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `books` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `book_code` VARCHAR(30) NOT NULL UNIQUE,
  `isbn` VARCHAR(30) DEFAULT NULL,
  `title` VARCHAR(200) NOT NULL,
  `title_km` VARCHAR(200) DEFAULT NULL,
  `author` VARCHAR(150) NOT NULL,
  `category_id` INT UNSIGNED NOT NULL,
  `publisher` VARCHAR(150) DEFAULT NULL,
  `publication_year` SMALLINT UNSIGNED DEFAULT NULL,
  `description` TEXT DEFAULT NULL,
  `cover_image` VARCHAR(255) DEFAULT NULL,
  `total_quantity` INT UNSIGNED NOT NULL DEFAULT 1,
  `available_quantity` INT UNSIGNED NOT NULL DEFAULT 1,
  `shelf_location` VARCHAR(50) DEFAULT NULL,
  `status` ENUM('available', 'low_stock', 'out_of_stock', 'archived') NOT NULL DEFAULT 'available',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_books_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX `idx_books_title` (`title`),
  INDEX `idx_books_isbn` (`isbn`),
  INDEX `idx_books_category` (`category_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. STUDENTS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `students` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `student_code` VARCHAR(30) NOT NULL UNIQUE,
  `full_name` VARCHAR(120) NOT NULL,
  `full_name_km` VARCHAR(120) DEFAULT NULL,
  `gender` ENUM('male', 'female', 'other') NOT NULL DEFAULT 'male',
  `date_of_birth` DATE DEFAULT NULL,
  `grade` VARCHAR(20) NOT NULL,
  `class_name` VARCHAR(20) NOT NULL,
  `phone` VARCHAR(30) DEFAULT NULL,
  `email` VARCHAR(120) DEFAULT NULL,
  `address` VARCHAR(255) DEFAULT NULL,
  `profile_image` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_students_grade_class` (`grade`, `class_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. TEACHERS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `teachers` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `teacher_code` VARCHAR(30) NOT NULL UNIQUE,
  `full_name` VARCHAR(120) NOT NULL,
  `full_name_km` VARCHAR(120) DEFAULT NULL,
  `gender` ENUM('male', 'female', 'other') NOT NULL DEFAULT 'male',
  `department` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(30) DEFAULT NULL,
  `email` VARCHAR(120) DEFAULT NULL,
  `profile_image` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_teachers_department` (`department`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. BORROWINGS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `borrowings` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `borrow_code` VARCHAR(30) NOT NULL UNIQUE,
  `borrower_type` ENUM('student', 'teacher') NOT NULL,
  `borrower_id` INT UNSIGNED NOT NULL,
  `requested_by_user_id` INT UNSIGNED DEFAULT NULL,
  `approved_by_user_id` INT UNSIGNED DEFAULT NULL,
  `borrow_date` DATE NOT NULL,
  `due_date` DATE NOT NULL,
  `status` ENUM('pending', 'approved', 'borrowed', 'returned', 'overdue', 'rejected') NOT NULL DEFAULT 'pending',
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_borrowings_requested_by` FOREIGN KEY (`requested_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_borrowings_approved_by` FOREIGN KEY (`approved_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  INDEX `idx_borrowings_status` (`status`),
  INDEX `idx_borrowings_due_date` (`due_date`),
  INDEX `idx_borrowings_borrower` (`borrower_type`, `borrower_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. BORROWING DETAILS TABLE (Line Items)
-- ---------------------------------------------------------------------
CREATE TABLE `borrowing_details` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `borrowing_id` INT UNSIGNED NOT NULL,
  `book_id` INT UNSIGNED NOT NULL,
  `quantity` INT UNSIGNED NOT NULL DEFAULT 1,
  `returned_quantity` INT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT `fk_bd_borrowing` FOREIGN KEY (`borrowing_id`) REFERENCES `borrowings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bd_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE RESTRICT,
  INDEX `idx_bd_borrowing` (`borrowing_id`),
  INDEX `idx_bd_book` (`book_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. RETURNS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `returns` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `borrowing_id` INT UNSIGNED NOT NULL,
  `processed_by_user_id` INT UNSIGNED DEFAULT NULL,
  `return_date` DATE NOT NULL,
  `overdue_days` INT UNSIGNED NOT NULL DEFAULT 0,
  `condition_note` ENUM('good', 'fair', 'damaged', 'lost') NOT NULL DEFAULT 'good',
  `remarks` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_returns_borrowing` FOREIGN KEY (`borrowing_id`) REFERENCES `borrowings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_returns_user` FOREIGN KEY (`processed_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. NOTIFICATIONS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `notifications` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `target_role` ENUM('all', 'admin', 'librarian', 'student', 'teacher') DEFAULT 'all',
  `type` ENUM('request_submitted', 'request_approved', 'request_rejected', 'due_soon', 'overdue', 'book_returned', 'system') NOT NULL,
  `title_en` VARCHAR(160) NOT NULL,
  `title_km` VARCHAR(180) NOT NULL,
  `message_en` TEXT NOT NULL,
  `message_km` TEXT NOT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  INDEX `idx_notif_read` (`is_read`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 10. SETTINGS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE `settings` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `setting_key` VARCHAR(80) NOT NULL UNIQUE,
  `setting_value` TEXT NOT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- SAMPLE SEED DATA
-- Note: Replace password hash with PHP password_hash('YourPassword', PASSWORD_DEFAULT)
-- during deployment on XAMPP.
-- =====================================================================

INSERT INTO `categories` (`name_en`, `name_km`, `code`, `description`) VALUES
('Mathematics', 'គណិតវិទ្យា', 'MATH', 'Algebra, geometry, calculus, and national exam preparation'),
('Physics', 'រូបវិទ្យា', 'PHYS', 'Mechanics, optics, electricity, and thermodynamics'),
('Chemistry', 'គីមីវិទ្យា', 'CHEM', 'Organic, inorganic, and laboratory experiments'),
('Biology', 'ជីវវិទ្យា', 'BIO', 'Botany, genetics, human anatomy, and ecology'),
('Khmer Literature', 'អក្សរសាស្ត្រខ្មែរ', 'KHM', 'Classic novels, poetry, grammar, and essays'),
('English', 'ភាសាអង់គ្លេស', 'ENG', 'Grammar, reading comprehension, and academic writing'),
('History', 'ប្រវត្តិវិទ្យា', 'HIST', 'Cambodian heritage and modern world history'),
('Geography', 'ភូមិវិទ្យា', 'GEO', 'Physical geography, climate, and maps'),
('Information Technology', 'ព័ត៌មានវិទ្យា', 'IT', 'Programming, networking, and digital literacy'),
('General Knowledge', 'ចំណេះដឹងទូទៅ', 'GEN', 'Encyclopedias, leadership, and study skills');

INSERT INTO `settings` (`setting_key`, `setting_value`) VALUES
('school_name_en', 'Khnar High School'),
('school_name_km', 'វិទ្យាល័យ ខ្នារ'),
('library_name_en', 'Khnar High School Library'),
('library_name_km', 'បណ្ណាល័យ វិទ្យាល័យ ខ្នារ'),
('default_loan_days_student', '7'),
('default_loan_days_teacher', '14'),
('max_books_student', '3'),
('max_books_teacher', '6'),
('academic_year', '2026-2027'),
('school_address', 'Khnar Commune, Kampong Thom Province, Cambodia'),
('school_phone', '+855 12 345 678'),
('school_email', 'library@khnarhighschool.edu.kh');
