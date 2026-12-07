import { describe, expect, it } from 'vitest';
import { isValidStudentCode, parseUserCsv, parseQuestionCsv } from '../csv-import';

/**
 * **IMPORT CSV** (mốc 7a) — kiểm tra nghiêm ngặt mã sinh viên và dữ liệu đầu vào.
 * Mã sinh viên sai định dạng phải bị từ chối (error), không được import.
 */

describe('isValidStudentCode · kiểm tra định dạng mã sinh viên', () => {
  it('mã hợp lệ (5–15 ký tự chữ và số) được chấp nhận', () => {
    expect(isValidStudentCode('B21DCCN001')).toBe(true);
    expect(isValidStudentCode('SV202401')).toBe(true);
    expect(isValidStudentCode('CT050201')).toBe(true);
    expect(isValidStudentCode('ABCDE')).toBe(true); // min 5
    expect(isValidStudentCode('A1B2C3D4E5F6G7H')).toBe(true); // 15 chars
  });

  it('mã sai định dạng bị từ chối', () => {
    expect(isValidStudentCode('')).toBe(false);               // rỗng
    expect(isValidStudentCode('ABC')).toBe(false);            // < 5 ký tự
    expect(isValidStudentCode('A'.repeat(16))).toBe(false);   // > 15 ký tự
    expect(isValidStudentCode('SV 2024 01')).toBe(false);     // khoảng trắng
    expect(isValidStudentCode('SV@2024!')).toBe(false);       // ký tự đặc biệt
    expect(isValidStudentCode('SV-2024')).toBe(false);        // dấu gạch ngang
  });
});

describe('parseUserCsv · import người dùng', () => {
  const header = 'fullName,email,role,studentCode,className\n';

  it('import thành công sinh viên với mã hợp lệ', () => {
    const csv = header + 'Trần Văn An,an@university.vn,student,B21DCCN001,DH12-CNTT';
    const result = parseUserCsv(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.imported).toHaveLength(1);
    expect(result.imported[0]!.studentCode).toBe('B21DCCN001');
    expect(result.imported[0]!.role).toBe('student');
    expect(result.imported[0]!.className).toBe('DH12-CNTT');
  });

  it('sinh viên với mã SV sai định dạng bị từ chối (không được import)', () => {
    const csv = header + 'Lê Thị Bình,binh@uni.vn,student,SV BAD CODE,DH12-CNTT';
    const result = parseUserCsv(csv);
    expect(result.imported).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.field).toBe('studentCode');
    expect(result.errors[0]!.message).toContain('sai định dạng');
  });

  it('sinh viên không có mã sinh viên bị từ chối', () => {
    const csv = header + 'Nguyễn Văn C,c@uni.vn,student,,DH12-CNTT';
    const result = parseUserCsv(csv);
    expect(result.imported).toHaveLength(0);
    expect(result.errors[0]!.field).toBe('studentCode');
  });

  it('giảng viên không cần mã sinh viên — import được', () => {
    const csv = header + 'PGS. Trần Giảng Viên,gv@university.vn,teacher,,';
    const result = parseUserCsv(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.imported).toHaveLength(1);
    expect(result.imported[0]!.role).toBe('teacher');
    expect(result.imported[0]!.studentCode).toBeUndefined();
  });

  it('email sai định dạng bị từ chối', () => {
    const csv = header + 'Nguyễn D,not-an-email,student,B21DCCN002,DH12-CNTT';
    const result = parseUserCsv(csv);
    expect(result.imported).toHaveLength(0);
    expect(result.errors[0]!.field).toBe('email');
  });

  it('tệp chỉ có header trả lỗi rõ ràng', () => {
    const result = parseUserCsv(header.trim());
    expect(result.imported).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
  });

  it('nhiều dòng hỗn hợp: đúng pass, sai bị lỗi riêng lẻ', () => {
    const csv =
      header +
      'Trần Văn An,an@uni.vn,student,B21DCCN001,DH12-CNTT\n' +
      'Nguyễn B,b@uni.vn,student,BAD CODE!!,DH12-CNTT\n' +
      'Lê C,c@uni.vn,teacher,,';
    const result = parseUserCsv(csv);
    expect(result.totalRows).toBe(3);
    expect(result.imported).toHaveLength(2); // An + C
    expect(result.errors).toHaveLength(1);   // B: mã SV sai
  });
});

describe('parseQuestionCsv · import câu hỏi trắc nghiệm', () => {
  const header = 'courseId,chapter,content,options,correctIndex,explanation\n';

  it('import thành công câu hỏi hợp lệ', () => {
    const csv =
      header + 'CS101,1,Lớp trong Java dùng từ khóa gì?,class|struct|type|interface,0,Từ khóa class tạo lớp trong Java.';
    const result = parseQuestionCsv(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.imported).toHaveLength(1);
    expect(result.imported[0]!.options).toHaveLength(4);
    expect(result.imported[0]!.correctIndex).toBe(0);
  });

  it('câu hỏi chỉ có 1 phương án bị từ chối', () => {
    const csv = header + 'CS101,1,Câu hỏi thiếu options,chi-mot-lua-chon,0,';
    const result = parseQuestionCsv(csv);
    expect(result.imported).toHaveLength(0);
    expect(result.errors[0]!.field).toBe('options');
  });

  it('chỉ số đáp án ngoài phạm vi bị từ chối', () => {
    const csv = header + 'CS101,1,Câu hỏi,A|B|C,5,Giải thích';
    const result = parseQuestionCsv(csv);
    expect(result.imported).toHaveLength(0);
    expect(result.errors[0]!.field).toBe('correctIndex');
  });
});
