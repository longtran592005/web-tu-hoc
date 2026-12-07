import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render-with-providers';
import { OfflineProvider } from '@/components/providers/offline-provider';

/** Mốc 8b.4 — banner ngoại tuyến toàn cục. */
describe('OfflineProvider', () => {
  afterEach(() => {
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
  });

  it('hiển thị banner khi trình duyệt mất mạng', () => {
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true });

    renderWithProviders(
      <OfflineProvider>
        <main>Nội dung</main>
      </OfflineProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/Bạn đang ngoại tuyến/);
    expect(screen.getByText('Nội dung')).toBeInTheDocument();
  });
});
