import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpAiService } from '../ai.service';
import type { AiCitation, AiMessage, SendAiMessagePayload } from '@/types';

/**
 * `httpAiService.streamMessage` chưa mở SSE thật (backend chưa có endpoint).
 * Nó phải fallback sang `POST /ai/messages` và phát đúng chuỗi callback thay vì
 * ném lỗi đồng bộ làm treo UI ở chế độ `NEXT_PUBLIC_USE_MOCK=false`.
 */

const payload: SendAiMessagePayload = {
  content: 'Giải thích đệ quy',
  mode: 'rag',
  scope: { scope: 'all', semanticEnabled: true },
};

const citation: AiCitation = {
  id: 'cit_1',
  kind: 'document',
  title: 'Bài giảng CTDL',
  snippet: 'Đệ quy gồm phần cơ sở và phần quy nạp.',
  relevance: 0.92,
  fromSharedCache: false,
};

const message: AiMessage = {
  id: 'msg_1',
  conversationId: 'conv_1',
  role: 'assistant',
  content: 'Đệ quy gồm phần cơ sở và phần quy nạp.',
  createdAt: '2026-10-27T00:00:00.000Z',
  status: 'done',
  origin: 'document-small-model',
  originDetail: 'Tài liệu học phần',
  citations: [citation],
  followUpQuestions: ['Cho ví dụ đệ quy?'],
  billed: true,
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('httpAiService.streamMessage fallback', () => {
  it('gọi POST /ai/messages với stream:false rồi phát meta/token/citation/follow-up/done', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ success: true, data: message }));
    vi.stubGlobal('fetch', fetchMock);

    const events: string[] = [];
    const result = await new Promise<AiMessage>((resolve, reject) => {
      httpAiService.streamMessage(payload, {
        onMeta: (meta) => {
          events.push(`meta:${meta.origin}:${meta.billed}`);
        },
        onToken: (token) => {
          events.push(`token:${token}`);
        },
        onCitation: (item) => {
          events.push(`citation:${item.id}`);
        },
        onFollowUp: (questions) => {
          events.push(`follow-up:${questions.join('|')}`);
        },
        onDone: resolve,
        onError: (error) => reject(new Error(`${error.code}: ${error.message}`)),
      });
    });

    expect(result).toBe(message);
    expect(events).toEqual([
      'meta:document-small-model:true',
      `token:${message.content}`,
      'citation:cit_1',
      'follow-up:Cho ví dụ đệ quy?',
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/ai\/messages$/);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(JSON.parse(String(init.body))).toMatchObject({ content: payload.content, stream: false });
  });

  it('gọi onError với mã lỗi từ envelope khi server trả 401', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Phiên đăng nhập đã hết hạn.' },
        },
        401,
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const error = await new Promise<{ message: string; code: string }>((resolve, reject) => {
      httpAiService.streamMessage(payload, {
        onDone: () => reject(new Error('Không được phát done khi server trả 401')),
        onError: resolve,
      });
    });

    expect(error).toEqual({
      message: 'Phiên đăng nhập đã hết hạn.',
      code: 'UNAUTHORIZED',
    });
  });
});
