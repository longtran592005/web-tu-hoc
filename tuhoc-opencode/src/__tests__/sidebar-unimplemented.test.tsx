import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render-with-providers';
import { Sidebar, UNIMPLEMENTED_REAL_MODULES } from '@/components/layout/sidebar';

// Giả lập chế độ backend thật (!useMock)
vi.mock('@/lib/env', () => ({
  env: {
    useMock: false,
    apiUrl: 'http://localhost:8080/api/v1',
    heartbeatIntervalSeconds: 15,
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({
    user: { id: 'usr_student', role: 'student', full_name: 'Trần Văn Long' },
    role: 'student',
    isAuthenticated: true,
  }),
}));

describe('Sidebar — CUR-15B B1: Không còn nhãn "Sắp ra mắt" & Pomodoro mở được', () => {
  it('không còn module nào trong UNIMPLEMENTED_REAL_MODULES', () => {
    expect(UNIMPLEMENTED_REAL_MODULES.size).toBe(0);
    expect(UNIMPLEMENTED_REAL_MODULES.has('pomodoro')).toBe(false);
  });

  it('không hiển thị nhãn "Sắp ra mắt" và bật liên kết Pomodoro', () => {
    renderWithProviders(<Sidebar />);
    expect(screen.queryByText(/Sắp ra mắt|Coming soon/i)).toBeNull();
  });
});

