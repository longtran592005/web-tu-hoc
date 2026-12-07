/**
 * Điểm vào (entry) của Web Worker cho **lõi soạn thảo Monaco** (mốc 5, mục 3).
 *
 * Vì sao cần tệp trung gian này thay vì trỏ thẳng vào `monaco-editor/...` trong
 * `new Worker(new URL('...', import.meta.url))`:
 *
 * - `monaco-editor@0.57` chỉ phát hành mã ESM cho worker. Khi `new URL()` nhận một
 *   *định danh gói* (bare specifier), webpack coi tệp đích là **asset thô** và sao
 *   chép nguyên mã ESM vào `static/media/…`; Terser sau đó không phân tích được
 *   (`'import', and 'export' cannot be used outside of module code`) ⇒ `next build` lỗi.
 * - Với một tệp **tương đối** trong `src/`, webpack tạo đúng một *worker entry chunk*
 *   rồi biên dịch/gộp mã của Monaco vào đó ⇒ chạy được cả ở `next dev` và `next build`.
 *
 * `MonacoEnvironment.getWorker` (xem `code-editor-inner.tsx`) trỏ tới tệp này bằng
 * đường dẫn tương đối nên worker được nạp cục bộ, KHÔNG cần CDN và vẫn chạy offline.
 */
import 'monaco-editor/editor/editor.worker.js';
