export interface CsvImportError {
  row: number;
  field?: string;
  message: string;
  raw?: string;
}

export interface ImportedUser {
  fullName: string;
  email: string;
  role: 'student' | 'teacher' | 'admin';
  studentCode?: string;
  className?: string;
}

export interface UserCsvImportResult {
  totalRows: number;
  imported: ImportedUser[];
  errors: CsvImportError[];
}

export interface ImportedQuestion {
  courseId: string;
  chapter: number;
  content: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuestionCsvImportResult {
  totalRows: number;
  imported: ImportedQuestion[];
  errors: CsvImportError[];
}

/**
 * Kiểm tra định dạng mã sinh viên (Mốc 7a).
 * Quy chuẩn: từ 5–12 ký tự chữ và số, không khoảng trắng, không ký tự đặc biệt.
 * Ví dụ hợp lệ: B21DCCN001, SV202401, CT050201.
 */
export function isValidStudentCode(code: string): boolean {
  if (!code || typeof code !== 'string') return false;
  const trimmed = code.trim();
  const pattern = /^[A-Za-z0-9]{5,15}$/;
  return pattern.test(trimmed);
}

export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Phân tích tệp CSV người dùng với kiểm tra mã sinh viên nghiêm ngặt
 */
export function parseUserCsv(csvContent: string): UserCsvImportResult {
  const lines = csvContent.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length <= 1) {
    return {
      totalRows: 0,
      imported: [],
      errors: [{ row: 0, message: 'Tệp CSV rỗng hoặc chỉ có dòng tiêu đề.' }],
    };
  }

  const header = lines[0]!.toLowerCase().split(',').map((h) => h.trim());
  const nameIdx = header.findIndex((h) => h.includes('name') || h.includes('ten') || h.includes('fullname'));
  const emailIdx = header.findIndex((h) => h.includes('email'));
  const roleIdx = header.findIndex((h) => h.includes('role') || h.includes('vaitro'));
  const codeIdx = header.findIndex((h) => h.includes('code') || h.includes('masv') || h.includes('mssv'));
  const classIdx = header.findIndex((h) => h.includes('class') || h.includes('lop'));

  if (nameIdx === -1 || emailIdx === -1) {
    return {
      totalRows: lines.length - 1,
      imported: [],
      errors: [{ row: 1, message: 'Thiếu cột bắt buộc: fullName và email.' }],
    };
  }

  const imported: ImportedUser[] = [];
  const errors: CsvImportError[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const rowNum = i + 1;
    const raw = lines[i]!;
    const cols = raw.split(',').map((c) => c.trim());

    const fullName = cols[nameIdx] ?? '';
    const email = cols[emailIdx] ?? '';
    const rawRole = (roleIdx !== -1 ? cols[roleIdx] : 'student') || 'student';
    const role: ImportedUser['role'] = rawRole === 'teacher' || rawRole === 'admin' ? rawRole : 'student';
    const studentCode = codeIdx !== -1 ? cols[codeIdx] : undefined;
    const className = classIdx !== -1 ? cols[classIdx] : undefined;

    if (!fullName) {
      errors.push({ row: rowNum, field: 'fullName', message: 'Họ tên không được để trống.', raw });
      continue;
    }

    if (!isValidEmail(email)) {
      errors.push({ row: rowNum, field: 'email', message: `Email '${email}' không hợp lệ.`, raw });
      continue;
    }

    if (role === 'student') {
      if (!studentCode) {
        errors.push({ row: rowNum, field: 'studentCode', message: 'Sinh viên bắt buộc phải có mã số sinh viên.', raw });
        continue;
      }
      if (!isValidStudentCode(studentCode)) {
        errors.push({
          row: rowNum,
          field: 'studentCode',
          message: `Mã sinh viên '${studentCode}' sai định dạng quy định (yêu cầu 5–15 ký tự chữ và số).`,
          raw,
        });
        continue;
      }
    }

    imported.push({
      fullName,
      email,
      role,
      studentCode: studentCode ? studentCode.toUpperCase() : undefined,
      className,
    });
  }

  return {
    totalRows: lines.length - 1,
    imported,
    errors,
  };
}

/**
 * Phân tích tệp CSV câu hỏi trắc nghiệm
 */
export function parseQuestionCsv(csvContent: string): QuestionCsvImportResult {
  const lines = csvContent.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length <= 1) {
    return {
      totalRows: 0,
      imported: [],
      errors: [{ row: 0, message: 'Tệp CSV rỗng hoặc chỉ có dòng tiêu đề.' }],
    };
  }

  const imported: ImportedQuestion[] = [];
  const errors: CsvImportError[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const rowNum = i + 1;
    const raw = lines[i]!;
    // format: courseId,chapter,content,options(pipe-separated),correctIndex,explanation
    const cols = raw.split(',').map((c) => c.trim());

    const courseId = cols[0] ?? '';
    const chapter = parseInt(cols[1] ?? '1', 10);
    const content = cols[2] ?? '';
    const rawOptions = cols[3] ?? '';
    const correctIndex = parseInt(cols[4] ?? '0', 10);
    const explanation = cols[5] ?? '';

    if (!courseId) {
      errors.push({ row: rowNum, field: 'courseId', message: 'Mã môn học không được để trống.', raw });
      continue;
    }
    if (!content) {
      errors.push({ row: rowNum, field: 'content', message: 'Nội dung câu hỏi không được để trống.', raw });
      continue;
    }

    const options = rawOptions.split('|').map((o) => o.trim()).filter((o) => o.length > 0);
    if (options.length < 2) {
      errors.push({ row: rowNum, field: 'options', message: 'Câu hỏi phải có ít nhất 2 phương án lựa chọn.', raw });
      continue;
    }

    if (isNaN(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
      errors.push({
        row: rowNum,
        field: 'correctIndex',
        message: `Chỉ số đáp án đúng '${cols[4]}' ngoài phạm vi lựa chọn (0 đến ${options.length - 1}).`,
        raw,
      });
      continue;
    }

    imported.push({
      courseId,
      chapter: isNaN(chapter) ? 1 : chapter,
      content,
      options,
      correctIndex,
      explanation,
    });
  }

  return {
    totalRows: lines.length - 1,
    imported,
    errors,
  };
}
