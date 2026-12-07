import { beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render-with-providers';
import { ProfileSummary } from '../profile-summary';
import { SCHOOL } from '@/lib/school';
import { useAuthStore } from '@/stores/auth.store';
import { mockAuthUsers } from '@/services/mock/data/users';

describe('ProfileSummary — Hiển thị thông tin trường, khoa, ngành và khóa/lớp', () => {
  beforeEach(() => {
    const student = mockAuthUsers.find((u) => u.id === 'usr_student_01')!;
    useAuthStore.setState({ user: student, initialized: true, status: 'authenticated' });
  });

  it('hiển thị chuẩn xác: Lớp DH12-CNTT · Khóa K12 (2023–2027) · Ngành Công nghệ thông tin · Khoa Công nghệ và Kỹ thuật', () => {
    renderWithProviders(<ProfileSummary />);

    // Kiểm tra dòng hiển thị tổng hợp
    const expectedLine = `Lớp DH12-CNTT · Khóa K12 (2023–2027) · Ngành ${SCHOOL.majorName} · ${SCHOOL.faculty}`;
    expect(screen.getAllByText(expectedLine).length).toBeGreaterThanOrEqual(1);

    // Kiểm tra trường và khoa
    expect(screen.getByText(SCHOOL.name)).toBeInTheDocument();
    expect(screen.getAllByText(SCHOOL.faculty).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(SCHOOL.majorName).length).toBeGreaterThanOrEqual(1);
  });
});
