import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render-with-providers';
import { UnderDevelopment } from '@/components/common/under-development';

describe('UnderDevelopment — hiển thị thông báo tính năng đang phát triển', () => {
  it('renders under development message with role="status"', () => {
    renderWithProviders(<UnderDevelopment />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders default hint message when no featureName provided', () => {
    renderWithProviders(<UnderDevelopment />);
    // Kiểm tra chứa text từ i18n key underDevelopmentTitle
    const statusEl = screen.getByRole('status');
    expect(statusEl).toBeInTheDocument();
    // Kiểm tra có text về phát triển
    expect(statusEl.textContent).toMatch(/phát triển|đang/i);
  });

  it('renders feature name when featureName is provided', () => {
    renderWithProviders(<UnderDevelopment featureName="Phân tích chi phí AI" />);
    expect(screen.getAllByText(/Phân tích chi phí AI/).length).toBeGreaterThan(0);
  });

  it('renders Construction icon (aria-hidden)', () => {
    renderWithProviders(<UnderDevelopment />);
    const statusEl = screen.getByRole('status');
    // svg icon có aria-hidden
    const icon = statusEl.querySelector('svg[aria-hidden="true"]');
    expect(icon).not.toBeNull();
  });

  it('applies custom className', () => {
    renderWithProviders(<UnderDevelopment className="test-custom-class" />);
    const statusEl = screen.getByRole('status');
    expect(statusEl).toHaveClass('test-custom-class');
  });
});

