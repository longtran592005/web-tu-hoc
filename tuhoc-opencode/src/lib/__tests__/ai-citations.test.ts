import { describe, expect, it } from 'vitest';
import {
  citationHref,
  citationIsAvailable,
  citationLabel,
  citationSnippet,
  extractCitationIndexes,
  hasValidCitation,
  isCitationRuleViolated,
  linkifyCitations,
  requiresCitation,
  resolveCitationRefs,
} from '../ai-citations';
import type { AiCitation } from '@/types';

const documentCitation: AiCitation = {
  id: 'cit_1',
  kind: 'document',
  title: 'Giáo trình Cấu trúc dữ liệu và giải thuật',
  subtitle: 'Giáo trình CTDL',
  documentId: 'doc_dsa_textbook',
  pageNumber: 45,
  snippet: 'Cây nhị phân tìm kiếm (BST) là cây nhị phân có tính chất: mọi nút trong cây con trái nhỏ hơn nút gốc và mọi nút trong cây con phải lớn hơn nút gốc.',
  relevance: 0.81,
  fromSharedCache: true,
};

const videoCitation: AiCitation = {
  id: 'cit_2',
  kind: 'video',
  title: 'Bài 3: Danh sách liên kết',
  subtitle: 'Video Bài 3',
  documentId: 'doc_dsa_youtube_linkedlist',
  timeSeconds: 750,
  timeLabel: '12:30',
  snippet: 'Khi xoá node, cần giải phóng bộ nhớ để tránh rò rỉ.',
  relevance: 0.77,
  fromSharedCache: true,
};

const brokenCitation: AiCitation = {
  id: 'cit_stale',
  kind: 'document',
  title: 'Quy chế đã bị xoá',
  // Không còn documentId ⇒ nguồn không còn khả dụng.
  snippet: 'Nội dung cũ.',
  relevance: 0.5,
  fromSharedCache: false,
};

describe('ai-citations · phân tích cú pháp [n]', () => {
  it('trích xuất chỉ số trích dẫn, sắp xếp và loại trùng', () => {
    expect(extractCitationIndexes('Xem [2] và [1], rồi [2] lần nữa.')).toEqual([1, 2]);
    expect(extractCitationIndexes('Không có trích dẫn nào')).toEqual([]);
  });

  it('ghép chỉ số với mảng trích dẫn, chỉ số ngoài phạm vi là không khả dụng', () => {
    const refs = resolveCitationRefs('Đoạn [1] và đoạn [3]', [documentCitation, videoCitation]);
    expect(refs).toHaveLength(2);
    expect(refs[0]).toEqual({ index: 1, citation: documentCitation, available: true });
    expect(refs[1].index).toBe(3);
    expect(refs[1].citation).toBeUndefined();
    expect(refs[1].available).toBe(false);
  });

  it('chỉ chuyển [n] trần sang link neo, không đụng link Markdown có sẵn', () => {
    expect(linkifyCitations('Xem [1] và [tài liệu](/documents/x)')).toBe(
      'Xem [1](#cite-1) và [tài liệu](/documents/x)',
    );
  });
});

describe('ai-citations · tính khả dụng của nguồn', () => {
  it('trích dẫn tài liệu/video cần documentId mới mở được', () => {
    expect(citationIsAvailable(documentCitation)).toBe(true);
    expect(citationIsAvailable(videoCitation)).toBe(true);
    expect(citationIsAvailable(brokenCitation)).toBe(false);
  });

  it('deep link đúng trang PDF và đúng giây video', () => {
    expect(citationHref(documentCitation)).toBe('/documents/doc_dsa_textbook?page=45');
    expect(citationHref(videoCitation)).toBe('/video/doc_dsa_youtube_linkedlist?t=750');
    expect(citationHref(brokenCitation)).toBe('');
  });

  /* ---- Mốc 6.1: nguồn "Từ diễn đàn" mở đúng bài gốc ---- */
  it('trích dẫn diễn đàn có threadId ⇒ mở /forum/[threadId]; thiếu threadId là nguồn không khả dụng', () => {
    const forumCitation: AiCitation = {
      id: 'cit_forum',
      kind: 'forum',
      threadId: 'q_07',
      title: 'Diễn đàn: Con trỏ trong C dùng để làm gì?',
      snippet: 'Con trỏ lưu địa chỉ…',
      relevance: 0.8,
      fromSharedCache: true,
    };
    expect(citationIsAvailable(forumCitation)).toBe(true);
    expect(citationHref(forumCitation)).toBe('/forum/q_07');
    expect(citationHref({ ...forumCitation, threadId: undefined })).toBe('');
    expect(citationIsAvailable({ ...forumCitation, threadId: undefined })).toBe(false);
  });

  it('nhãn và đoạn trích ngắn gọn dùng được trong thẻ nguồn', () => {
    expect(citationLabel(documentCitation)).toBe('Giáo trình CTDL, trang 45');
    expect(citationLabel(videoCitation)).toBe('Video Bài 3, 12:30');
    expect(citationSnippet(documentCitation, 30)).toHaveLength(30);
    expect(citationSnippet(documentCitation, 30).endsWith('…')).toBe(true);
  });
});

describe('ai-citations · quy tắc bắt buộc trích dẫn', () => {
  it('chỉ câu trả lời dựa trên tài liệu/model mới bắt buộc có nguồn', () => {
    expect(requiresCitation('document-small-model')).toBe(true);
    expect(requiresCitation('strong-model')).toBe(true);
    expect(requiresCitation('faq')).toBe(false);
    expect(requiresCitation('cache')).toBe(false);
    expect(requiresCitation('no-context')).toBe(false);
    expect(requiresCitation('document-retrieval')).toBe(false);
  });

  it('câu trả lời dựa trên tài liệu có nguồn hợp lệ thì không vi phạm', () => {
    const answer = 'Mình tổng hợp từ học liệu:\n- Cây nhị phân tìm kiếm ... [1]';
    expect(hasValidCitation(answer, [documentCitation])).toBe(true);
    expect(isCitationRuleViolated(answer, [documentCitation], 'document-small-model')).toBe(false);
  });

  it('thiếu nguồn hoặc nguồn đã bị xoá thì bị coi là lỗi', () => {
    expect(isCitationRuleViolated('Trả lời không có nguồn', [], undefined)).toBe(false);
    expect(isCitationRuleViolated('Trả lời không có nguồn', [], 'document-small-model')).toBe(true);
    expect(hasValidCitation('Xem [1]', [brokenCitation])).toBe(false);
    expect(isCitationRuleViolated('Xem [1]', [brokenCitation], 'strong-model')).toBe(true);
  });
});
