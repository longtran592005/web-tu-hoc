import type { Database, SqlJsStatic } from 'sql.js';

/**
 * Chạy SQL THẬT trong trình duyệt bằng **sql.js (WASM)** (mốc 5, mục 1).
 *
 * - Nạp chậm (chỉ khi mở bài SQL / sân chơi SQL) nên không làm tăng First Load JS.
 * - File wasm nằm trong `public/sql-js/` nên chạy được **không cần mạng**.
 * - Mỗi test chạy trên một cơ sở dữ liệu mới (schema + dữ liệu mẫu rồi tới truy vấn)
 *   để kết quả không phụ thuộc lẫn nhau.
 */

let sqlPromise: Promise<SqlJsStatic> | null = null;

async function loadSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = (async () => {
      const sqlJsModule = await import('sql.js');
      const initSqlJs = sqlJsModule.default;
      return initSqlJs({ locateFile: (file: string) => `/sql-js/${file}` });
    })();
  }
  return sqlPromise;
}

export interface SqlRunResult {
  ok: boolean;
  /** Kết quả dạng bảng (mỗi ô là chuỗi) */
  rows: string[][];
  /** Kết quả dạng văn bản: mỗi hàng một dòng, cột ngăn bởi " | " */
  text: string;
  /** Thông báo lỗi SQL (nếu có) */
  error?: string;
  executionMs: number;
}

export interface RunSqlInput {
  /** Lệnh tạo schema + dữ liệu mẫu (chạy trước truy vấn) */
  setup?: string;
  /** Truy vấn của sinh viên */
  sql: string;
}

export async function runSql({ setup, sql }: RunSqlInput): Promise<SqlRunResult> {
  const started = Date.now();
  let database: Database | null = null;
  try {
    const SQL = await loadSqlJs();
    database = new SQL.Database();
    if (setup && setup.trim()) database.run(setup);

    const results = database.exec(sql);
    const last = results.length > 0 ? results[results.length - 1] : undefined;
    const rows = last
      ? last.values.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))))
      : [];

    return {
      ok: true,
      rows,
      text: rows.map((row) => row.join(' | ')).join('\n'),
      executionMs: Date.now() - started,
    };
  } catch (error) {
    return {
      ok: false,
      rows: [],
      text: '',
      error: error instanceof Error ? error.message : String(error),
      executionMs: Date.now() - started,
    };
  } finally {
    database?.close();
  }
}
