import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render-with-providers';
import { SimulatedDataBadge } from '../simulated-data-badge';
import { SIMULATED_LABEL_TEXT } from '@/types/analytics';
import { SIMULATED_AI_ARCHIVE_META } from '@/services/mock/data/ai-logs-sim';

describe('SimulatedDataBadge — nhãn mô phỏng ở giao diện (Mốc 7a)', () => {
  it('hiển thị nhãn chính xác "Mô phỏng — seed cố định" ở giao diện', () => {
    renderWithProviders(<SimulatedDataBadge seed={SIMULATED_AI_ARCHIVE_META.seed} />);

    const badge = screen.getByTestId('simulated-data-badge');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent(SIMULATED_LABEL_TEXT);
    expect(badge).toHaveTextContent('Mô phỏng — seed cố định');
  });

  it('hỗ trợ chế độ iconOnly với nhãn ẩn cho screen readers', () => {
    renderWithProviders(<SimulatedDataBadge iconOnly />);

    const badge = screen.getByTestId('simulated-data-badge');
    expect(badge).toBeInTheDocument();
    expect(badge.querySelector('.sr-only')).toHaveTextContent('Mô phỏng — seed cố định');
  });

  it('khớp chính xác giá trị marker ở nơi lưu dữ liệu', () => {
    expect(SIMULATED_AI_ARCHIVE_META.marker).toBe('MÔ PHỎNG — SEED CỐ ĐỊNH');
    expect(SIMULATED_AI_ARCHIVE_META.seed).toBe(202_710_14);
  });
});
