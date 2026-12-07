import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { LoginForm } from '../login-form';
import { AppError } from '@/lib/errors';
import * as authHook from '@/hooks/use-auth';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, params?: Record<string, unknown>) => {
    if (key === 'auth.login.code') return 'Mã đăng nhập';
    if (key === 'auth.login.password') return 'Mật khẩu';
    if (key === 'auth.login.submit') return 'Đăng nhập';
    if (key === 'auth.login.rememberMe') return 'Ghi nhớ đăng nhập';
    if (key === 'auth.login.forgotPassword') return 'Quên mật khẩu?';
    if (key === 'auth.login.success') return 'Đăng nhập thành công';
    if (params) return `${key} ${JSON.stringify(params)}`;
    return key;
  },
}));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: () => null }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('LoginForm - Error Handling & Vietnamese Messages', () => {
  it('hiển thị lỗi mất kết nối máy chủ và có nút "Thử lại"', async () => {
    const loginMock = vi.fn().mockRejectedValue(
      new AppError('NETWORK_ERROR', 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra lại mạng.', 0),
    );
    vi.spyOn(authHook, 'useAuth').mockReturnValue({
      login: loginMock,
      user: null,
      status: 'unauthenticated',
      initialized: true,
      isAuthenticated: false,
      role: undefined,
      logout: vi.fn(),
      register: vi.fn(),
      switchRole: vi.fn(),
      updateProfile: vi.fn(),
      hasPermission: () => false,
      hasAnyPermission: () => false,
    });

    render(<LoginForm />);

    fireEvent.change(screen.getByPlaceholderText('2300273'), { target: { value: '21020001' } });
    fireEvent.change(screen.getByPlaceholderText('••••••'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    expect(screen.getByText('Không thể kết nối tới máy chủ. Vui lòng kiểm tra lại mạng.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('hiển thị lỗi tài khoản bị khóa 423 kèm số phút', async () => {
    const loginMock = vi.fn().mockRejectedValue(
      new AppError(
        'SESSION_LOCKED',
        'Tài khoản tạm thời bị khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau 15 phút.',
        423,
      ),
    );
    vi.spyOn(authHook, 'useAuth').mockReturnValue({
      login: loginMock,
      user: null,
      status: 'unauthenticated',
      initialized: true,
      isAuthenticated: false,
      role: undefined,
      logout: vi.fn(),
      register: vi.fn(),
      switchRole: vi.fn(),
      updateProfile: vi.fn(),
      hasPermission: () => false,
      hasAnyPermission: () => false,
    });

    render(<LoginForm />);

    fireEvent.change(screen.getByPlaceholderText('2300273'), { target: { value: '21020001' } });
    fireEvent.change(screen.getByPlaceholderText('••••••'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    expect(
      screen.getByText('Tài khoản tạm thời bị khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau 15 phút.'),
    ).toBeInTheDocument();
  });

  it('hiển thị lỗi sai mật khẩu 401', async () => {
    const loginMock = vi.fn().mockRejectedValue(
      new AppError('UNAUTHORIZED', 'Mã đăng nhập hoặc mật khẩu không chính xác.', 401),
    );
    vi.spyOn(authHook, 'useAuth').mockReturnValue({
      login: loginMock,
      user: null,
      status: 'unauthenticated',
      initialized: true,
      isAuthenticated: false,
      role: undefined,
      logout: vi.fn(),
      register: vi.fn(),
      switchRole: vi.fn(),
      updateProfile: vi.fn(),
      hasPermission: () => false,
      hasAnyPermission: () => false,
    });

    render(<LoginForm />);

    fireEvent.change(screen.getByPlaceholderText('2300273'), { target: { value: '21020001' } });
    fireEvent.change(screen.getByPlaceholderText('••••••'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    expect(screen.getByText('Mã đăng nhập hoặc mật khẩu không chính xác.')).toBeInTheDocument();
  });

  it('hiển thị lỗi máy chủ 500', async () => {
    const loginMock = vi.fn().mockRejectedValue(
      new AppError('SERVER_ERROR', 'Máy chủ gặp sự cố nội bộ. Vui lòng thử lại sau.', 500),
    );
    vi.spyOn(authHook, 'useAuth').mockReturnValue({
      login: loginMock,
      user: null,
      status: 'unauthenticated',
      initialized: true,
      isAuthenticated: false,
      role: undefined,
      logout: vi.fn(),
      register: vi.fn(),
      switchRole: vi.fn(),
      updateProfile: vi.fn(),
      hasPermission: () => false,
      hasAnyPermission: () => false,
    });

    render(<LoginForm />);

    fireEvent.change(screen.getByPlaceholderText('2300273'), { target: { value: '21020001' } });
    fireEvent.change(screen.getByPlaceholderText('••••••'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    expect(screen.getByText('Máy chủ gặp sự cố nội bộ. Vui lòng thử lại sau.')).toBeInTheDocument();
  });
});
