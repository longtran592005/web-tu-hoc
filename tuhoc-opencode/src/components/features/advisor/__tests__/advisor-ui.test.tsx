import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AI_CODE_MAX_LINES } from '@/lib/constants';
import { renderWithProviders } from '@/test/render-with-providers';
import { ChatComposer, type ChatComposerProps, type ComposerSubmit } from '../chat-composer';
import { ChatMessage } from '../chat-message';
import { CitationCard } from '../citation-card';
import { QuotaBanner } from '../quota-banner';
import { AiCostBadge } from '@/components/common/ai-cost-badge';
import type { AiCitation, AiMessage, AiChatMode, QuotaState } from '@/types';

/**
 * Kiểm thử component của AI cố vấn (mốc 3, mục 9):
 * ô nhập + giới hạn ký tự, nhãn nguồn minh bạch, thẻ trích dẫn và chip quota.
 */

function makeMessage(overrides: Partial<AiMessage> = {}): AiMessage {
  return {
    id: 'msg_1',
    conversationId: 'conv_1',
    role: 'assistant',
    content: 'Nội dung trả lời',
    createdAt: '2026-01-01T00:00:00.000Z',
    status: 'done',
    billed: false,
    ...overrides,
  };
}

const documentCitation: AiCitation = {
  id: 'cit_doc',
  kind: 'document',
  title: 'Giáo trình Cấu trúc dữ liệu và giải thuật',
  subtitle: 'Giáo trình CTDL',
  documentId: 'doc_dsa_textbook',
  pageNumber: 45,
  snippet: 'Cây nhị phân tìm kiếm là cây nhị phân có tính chất sắp xếp theo khoá.',
  relevance: 0.82,
  fromSharedCache: true,
};

const brokenCitation: AiCitation = {
  id: 'cit_broken',
  kind: 'document',
  title: 'Tài liệu đã bị xoá',
  snippet: 'Nội dung cũ.',
  relevance: 0.4,
  fromSharedCache: false,
};

function ControlledComposer({
  initial = '',
  mode = 'rag',
  onSubmit,
  ...rest
}: {
  initial?: string;
  mode?: AiChatMode;
  onSubmit?: (options: ComposerSubmit) => void;
} & Omit<Partial<ChatComposerProps>, 'value' | 'onChange' | 'mode' | 'onSubmit'>) {
  const [value, setValue] = useState(initial);
  return (
    <ChatComposer
      value={value}
      onChange={setValue}
      mode={mode}
      onSubmit={onSubmit ?? (() => undefined)}
      {...rest}
    />
  );
}

describe('ChatComposer · ô soạn câu hỏi', () => {
  it('hiển thị bộ đếm ký tự theo giới hạn cấu hình', () => {
    renderWithProviders(<ControlledComposer initial="abc" maxChars={100} />);
    expect(screen.getByText('3/100')).toBeInTheDocument();
  });

  it('Enter gửi câu hỏi đã gõ', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<ControlledComposer onSubmit={onSubmit} />);

    const input = screen.getByRole('textbox', { name: /Hỏi về bài học/ });
    await user.type(input, 'Cây nhị phân tìm kiếm là gì?{Enter}');

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0].content).toBe('Cây nhị phân tìm kiếm là gì?');
  });

  it('Shift+Enter xuống dòng và KHÔNG gửi', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<ControlledComposer onSubmit={onSubmit} />);

    const input = screen.getByRole('textbox', { name: /Hỏi về bài học/ });
    await user.type(input, 'dòng một{Shift>}{Enter}{/Shift}dòng hai');

    expect(onSubmit).not.toHaveBeenCalled();
    expect(input).toHaveValue('dòng một\ndòng hai');
  });

  it('chặn gửi khi vượt giới hạn ký tự', () => {
    renderWithProviders(<ControlledComposer initial="abcdef" maxChars={5} />);
    expect(screen.getByText('6/5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gửi câu hỏi/ })).toBeDisabled();
  });

  it('khi đang trả lời thì hiện nút Dừng và không có nút gửi', async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    renderWithProviders(<ControlledComposer initial="abc" streaming onStop={onStop} />);

    expect(screen.queryByRole('button', { name: /Gửi câu hỏi/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Dừng$/ }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('khi hết lượt AI thì nút gửi chuyển thành tìm miễn phí', () => {
    renderWithProviders(<ControlledComposer initial="abc" quotaExhausted />);
    expect(
      screen.getByRole('button', { name: /Tìm trong tài liệu và câu hỏi đã có/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Không tốn lượt')).toBeInTheDocument();
  });

  it('hiện gợi ý câu hỏi tương tự và miễn phí', async () => {
    const user = userEvent.setup();
    const onUseSuggestion = vi.fn();
    renderWithProviders(
      <ControlledComposer
        onUseSuggestion={onUseSuggestion}
        suggestions={[
          {
            id: 'sug_1',
            kind: 'faq',
            question: 'Vì sao effect chạy hai lần?',
            preview: 'Vì React 18 kiểm tra...',
            free: true,
          },
        ]}
      />,
    );

    expect(screen.getByText('Câu hỏi tương tự đã có')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Vì sao effect chạy hai lần?' }));
    expect(onUseSuggestion).toHaveBeenCalledTimes(1);
  });

  it('chế độ giải thích code có ô dán code và bộ đếm dòng', () => {
    renderWithProviders(<ControlledComposer mode="code-explain" />);
    const codeArea = screen.getByRole('textbox', { name: 'Đoạn mã' });
    expect(codeArea).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`1/${AI_CODE_MAX_LINES} dòng`))).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ngôn ngữ' })).toBeInTheDocument();
  });
});

describe('ChatMessage · nhãn nguồn minh bạch (mục 5)', () => {
  it('hiện nhãn "Từ FAQ" cho câu trả lời miễn phí', () => {
    renderWithProviders(<ChatMessage message={makeMessage({ origin: 'faq', billed: false })} />);
    expect(screen.getByText('Từ FAQ')).toBeInTheDocument();
  });

  it('hiện nhãn "Từ tài liệu (model nhỏ)" và số lượt đã dùng', () => {
    renderWithProviders(
      <ChatMessage
        message={makeMessage({
          origin: 'document-small-model',
          billed: true,
          tokensUsed: 120,
          modelUsed: 'alh-small-rag-v2',
        })}
      />,
    );
    expect(screen.getByText('Từ tài liệu (model nhỏ)')).toBeInTheDocument();
    expect(screen.getByText('Đã dùng 1 lượt AI (120 token)')).toBeInTheDocument();
  });

  it('hiện nhãn "Không tìm thấy trong tài liệu" khi thiếu ngữ cảnh', () => {
    renderWithProviders(<ChatMessage message={makeMessage({ origin: 'no-context' })} />);
    expect(screen.getByText('Không tìm thấy trong tài liệu')).toBeInTheDocument();
  });

  it('cảnh báo khi câu trả lời dựa trên tài liệu nhưng thiếu trích dẫn', () => {
    renderWithProviders(
      <ChatMessage
        message={makeMessage({ origin: 'document-small-model', billed: true, content: 'Không có nguồn nào.' })}
      />,
    );
    expect(
      screen.getByText(/thiếu trích dẫn hợp lệ/),
    ).toBeInTheDocument();
  });
});

describe('ChatMessage · chip trích dẫn [n] (mục 4)', () => {
  it('bấm chip [1] thì mở đúng nguồn', async () => {
    const user = userEvent.setup();
    const onOpenCitation = vi.fn();
    renderWithProviders(
      <ChatMessage
        message={makeMessage({
          origin: 'document-small-model',
          billed: true,
          content: 'Mình tổng hợp từ học liệu: cây nhị phân tìm kiếm [1].',
          citations: [documentCitation],
        })}
        onOpenCitation={onOpenCitation}
      />,
    );

    const chip = await screen.findByRole(
      'button',
      { name: /Giáo trình CTDL, trang 45/ },
      { timeout: 5000 },
    );
    await user.click(chip);
    expect(onOpenCitation).toHaveBeenCalledWith(documentCitation);
  });

  it('nguồn đã bị xoá thì chip bị vô hiệu hoá và ghi rõ không còn khả dụng', async () => {
    const user = userEvent.setup();
    const onOpenCitation = vi.fn();
    renderWithProviders(
      <ChatMessage
        message={makeMessage({
          origin: 'document-small-model',
          billed: true,
          content: 'Dẫn nguồn cũ [1].',
          citations: [brokenCitation],
        })}
        onOpenCitation={onOpenCitation}
      />,
    );

    const chip = await screen.findByRole(
      'button',
      { name: /Nguồn không còn khả dụng/ },
      { timeout: 5000 },
    );
    await user.click(chip);
    expect(onOpenCitation).not.toHaveBeenCalled();
  });
});

describe('CitationCard · thẻ nguồn', () => {
  it('hiện nhãn nguồn kèm trang và mở được khi còn tồn tại', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    renderWithProviders(<CitationCard citation={documentCitation} index={1} onOpen={onOpen} />);

    expect(screen.getByText('Giáo trình CTDL, trang 45')).toBeInTheDocument();
    await user.click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledWith(documentCitation);
  });

  it('nguồn đã xoá thì nút bị vô hiệu hoá và cảnh báo', () => {
    renderWithProviders(<CitationCard citation={brokenCitation} index={1} />);
    expect(screen.getByText('Nguồn không còn khả dụng')).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeDisabled();
  });
});

describe('QuotaBanner · chip quota theo ngày giờ Việt Nam (mục 7)', () => {
  function makeQuota(overrides: Partial<QuotaState> = {}): QuotaState {
    return {
      userId: 'usr_student_01',
      role: 'student',
      quotaDate: '2026-01-01',
      dailyLimit: 30,
      usedToday: 12,
      bonusFromBadges: 0,
      remaining: 18,
      savedToday: 6,
      resetsAt: '2026-01-01T17:00:00.000Z',
      exhausted: false,
      ...overrides,
    };
  }

  it('hiển thị "Còn x/y lượt hôm nay" và mức bình thường', () => {
    renderWithProviders(<QuotaBanner quota={makeQuota()} secondsToReset={3_600} />);
    expect(screen.getByText('Còn 18/30 lượt hôm nay')).toBeInTheDocument();
    expect(screen.getByTestId('advisor-quota-chip')).toHaveAttribute('data-quota-level', 'ok');
  });

  it('đổi mức cảnh báo khi còn ít lượt', () => {
    renderWithProviders(<QuotaBanner quota={makeQuota({ usedToday: 27, remaining: 3 })} />);
    expect(screen.getByTestId('advisor-quota-chip')).toHaveAttribute('data-quota-level', 'critical');
    expect(screen.getByText('Rất ít lượt')).toBeInTheDocument();
  });

  it('đánh dấu rõ khi đã hết lượt', () => {
    renderWithProviders(<QuotaBanner quota={makeQuota({ usedToday: 30, remaining: 0, exhausted: true })} />);
    expect(screen.getByTestId('advisor-quota-chip')).toHaveAttribute('data-quota-level', 'exhausted');
    expect(screen.getByText('Hết lượt')).toBeInTheDocument();
  });
});

describe('AiCostBadge · nhãn chi phí', () => {
  it('câu miễn phí từ cache ghi rõ "Miễn phí" ở tooltip', () => {
    renderWithProviders(<AiCostBadge billed={false} origin="cache" />);
    expect(screen.getByText('Từ cache')).toBeInTheDocument();
  });

  it('câu tốn lượt thì ghi rõ "Tốn 1 lượt AI"', () => {
    renderWithProviders(<AiCostBadge billed origin="strong-model" />);
    expect(screen.getByText('Model mạnh')).toBeInTheDocument();
    expect(screen.getByText('Tốn 1 lượt AI')).toBeInTheDocument();
  });
});
