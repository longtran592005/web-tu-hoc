import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { AboutView } from '../about-view';
import { FACULTIES, LEADERSHIP, MAJORS, SCHOOL } from '@/lib/school';

describe('AboutView — Trang Giới thiệu trường Đại học Thái Bình', () => {
  it('hiển thị đầy đủ thông tin trường, acronym và chú thích nguồn', () => {
    renderWithProviders(<AboutView />);

    expect(screen.getByText(SCHOOL.name)).toBeInTheDocument();
    expect(screen.getByText(SCHOOL.acronym)).toBeInTheDocument();
    expect(screen.getByText(SCHOOL.fullName)).toBeInTheDocument();
    expect(screen.getAllByText(SCHOOL.noteSourceVi).length).toBeGreaterThanOrEqual(1);
  });

  it('hiển thị Ban Giám hiệu gồm đúng 3 lãnh đạo', () => {
    renderWithProviders(<AboutView />);

    const boardMembers = LEADERSHIP.filter((l) => l.isBoard);
    expect(boardMembers).toHaveLength(3);

    for (const member of boardMembers) {
      expect(screen.getByText(member.name)).toBeInTheDocument();
      expect(screen.getAllByText(member.titleVi).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('hiển thị Khoa Công nghệ và Kỹ thuật nổi bật với 3 cán bộ và 3 ngành đào tạo', () => {
    renderWithProviders(<AboutView />);

    expect(screen.getByText('Khoa Công nghệ và Kỹ thuật')).toBeInTheDocument();
    expect(screen.getByText('Khoa chủ quản hệ thống')).toBeInTheDocument();

    // 3 cán bộ khoa CN&KT
    expect(screen.getByText('Trần Công Thức')).toBeInTheDocument();
    expect(screen.getByText('Trần Hữu Anh')).toBeInTheDocument();
    expect(screen.getByText('Trần Thế Quang')).toBeInTheDocument();

    // 3 ngành đào tạo
    expect(screen.getByText('CNTT')).toBeInTheDocument();
    expect(screen.getByText('CK')).toBeInTheDocument();
    expect(screen.getByText('DDT')).toBeInTheDocument();
    expect(screen.getByText('Đang áp dụng trên hệ thống')).toBeInTheDocument();
  });

  it('hiển thị các khoa khác và cho phép mở xem danh sách ngành và cán bộ', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AboutView />);

    // Tên 2 khoa còn lại
    expect(screen.getByText('Khoa Kinh tế, Luật và Quan hệ quốc tế')).toBeInTheDocument();
    expect(screen.getByText('Khoa Sư phạm và Giáo dục')).toBeInTheDocument();

    // Bấm mở accordion Khoa Kinh tế, Luật và Quan hệ quốc tế
    const econTrigger = screen.getByText('Khoa Kinh tế, Luật và Quan hệ quốc tế');
    await user.click(econTrigger);

    // Thấy trưởng khoa Trần Bách Hiếu và các ngành
    expect(screen.getByText('Trần Bách Hiếu')).toBeInTheDocument();
    expect(screen.getByText('QLKT')).toBeInTheDocument();
    expect(screen.getByText('QTKD')).toBeInTheDocument();
    expect(screen.getByText('TCNH')).toBeInTheDocument();
    expect(screen.getByText('KT')).toBeInTheDocument();
    expect(screen.getByText('LUAT')).toBeInTheDocument();
    expect(screen.getByText('CCT')).toBeInTheDocument();
    expect(screen.getByText('QHQT')).toBeInTheDocument();

    // Bấm mở Khoa Sư phạm và Giáo dục
    const eduTrigger = screen.getByText('Khoa Sư phạm và Giáo dục');
    await user.click(eduTrigger);

    expect(screen.getByText('TS. Nguyễn Văn Hiến')).toBeInTheDocument();
    expect(screen.getByText('TS. Đinh Ngọc Chính')).toBeInTheDocument();
  });

  it('hiển thị bảng quy tắc khóa/lớp/mã SV đủ 4 khóa và có caption a11y', () => {
    renderWithProviders(<AboutView />);

    expect(screen.getByText('Khóa, lớp và quy tắc mã sinh viên')).toBeInTheDocument();

    // 4 khóa
    expect(screen.getAllByText(/K12/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/K13/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/K14/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/K15/).length).toBeGreaterThanOrEqual(1);

    // Lớp và ví dụ mã
    expect(screen.getByText('DH12-CNTT')).toBeInTheDocument();
    expect(screen.getByText('2300273')).toBeInTheDocument();
    expect(screen.getByText('2600165')).toBeInTheDocument();
  });

  it('tất cả 10 ngành và 3 khoa đều được hiển thị hoặc có mặt trong dữ liệu', () => {
    expect(MAJORS).toHaveLength(10);
    expect(FACULTIES).toHaveLength(3);
  });
});
