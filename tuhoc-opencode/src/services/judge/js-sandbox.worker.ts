/**
 * **Web Worker chạy JavaScript của người học** (mốc 5, mục 1).
 *
 * Vì sao phải là Worker: mã người dùng KHÔNG bao giờ được chạy trên luồng chính.
 * Worker bị luồng chính `terminate()` khi quá thời gian, nên vòng lặp vô hạn không
 * treo giao diện.
 *
 * Hợp đồng chạy JavaScript trong bản demo:
 * - Người học viết một hàm `solve(input)` trả về kết quả (chuỗi/số).
 * - Nếu không có `solve`, toàn bộ nội dung in ra bằng lệnh in của JavaScript được coi là kết quả.
 * - Chỉ hỗ trợ code **đồng bộ**; môi trường DOM/mạng bị chặn.
 *
 * Tệp này tự chứa (không import) để webpack đóng gói gọn thành một worker riêng.
 */

interface SandboxRequest {
  id: string;
  code: string;
  input: string;
  maxOutputChars: number;
}

interface SandboxResponse {
  id: string;
  ok: boolean;
  stdout: string;
  stderr: string;
  executionMs: number;
}

/** `self` trong worker được mô tả tối thiểu để tránh phụ thuộc lib webworker */
const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<SandboxRequest>) => void) | null;
  postMessage: (message: SandboxResponse) => void;
};

function formatValue(value: unknown, depth = 0): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  const type = typeof value;
  if (type === 'string') return value as string;
  if (type === 'number' || type === 'boolean' || type === 'bigint') return String(value);
  if (type === 'function') return '[Function]';
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (Array.isArray(value)) {
    if (depth > 1) return '[Array]';
    return `[${value.map((item) => formatValue(item, depth + 1)).join(', ')}]`;
  }
  if (type === 'object') {
    if (depth > 1) return '[Object]';
    try {
      return (
        '{' +
        Object.entries(value as Record<string, unknown>)
          .map(([key, item]) => `${key}: ${formatValue(item, depth + 1)}`)
          .join(', ') +
        '}'
      );
    } catch {
      return '[Object]';
    }
  }
  return String(value);
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n… (đã cắt bớt ${text.length - max} ký tự)`;
}

ctx.onmessage = (event: MessageEvent<SandboxRequest>) => {
  const started = Date.now();
  const { id, code, input, maxOutputChars } = event.data;

  const logs: string[] = [];
  let logChars = 0;
  const pushLog = (chunk: string) => {
    // Chặn log "làm ngập" bộ nhớ: bỏ qua khi đã vượt 4× giới hạn hiển thị
    if (logChars > maxOutputChars * 4) return;
    logs.push(chunk);
    logChars += chunk.length + 1;
  };

  const sandboxConsole = {
    log: (...args: unknown[]) => pushLog(args.map((value) => formatValue(value)).join(' ')),
    info: (...args: unknown[]) => pushLog(args.map((value) => formatValue(value)).join(' ')),
    debug: (...args: unknown[]) => pushLog(args.map((value) => formatValue(value)).join(' ')),
    warn: (...args: unknown[]) => pushLog(args.map((value) => formatValue(value)).join(' ')),
    error: (...args: unknown[]) => pushLog(args.map((value) => formatValue(value)).join(' ')),
  };

  const blocked = () => {
    throw new Error('Truy cập bị chặn trong môi trường chấm bài (DOM/mạng không được phép).');
  };

  try {
    /* Mã của người học được chạy trong Worker đã bị chặn DOM/mạng; `new Function` là
       cách duy nhất để thực thi `solve()` do sinh viên viết, và mọi thứ đều được
       shadow để không chạm tới API thật. */
    const runner = new Function(
      'input',
      'console',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'importScripts',
      'postMessage',
      'self',
      'window',
      'document',
      '"use strict";\n' +
        `${code}\n` +
        ';if (typeof solve === "function") { return solve(input); }\n' +
        'return undefined;',
    );

    const result = runner(
      input,
      sandboxConsole,
      blocked,
      blocked,
      blocked,
      blocked,
      blocked,
      blocked,
      blocked,
      blocked,
    );

    if (result && typeof (result as Promise<unknown>).then === 'function') {
      ctx.postMessage({
        id,
        ok: false,
        stdout: '',
        stderr: 'Chỉ hỗ trợ code đồng bộ. Hàm `solve` không được trả về Promise.',
        executionMs: Date.now() - started,
      });
      return;
    }

    const stdout = result !== undefined ? formatValue(result) : logs.join('\n');
    ctx.postMessage({
      id,
      ok: true,
      stdout: truncate(stdout, maxOutputChars),
      stderr: '',
      executionMs: Date.now() - started,
    });
  } catch (error) {
    ctx.postMessage({
      id,
      ok: false,
      stdout: truncate(logs.join('\n'), maxOutputChars),
      stderr: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
      executionMs: Date.now() - started,
    });
  }
};
