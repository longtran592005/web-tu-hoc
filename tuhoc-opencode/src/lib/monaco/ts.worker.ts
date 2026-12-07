/**
 * Điểm vào (entry) của Web Worker cho **dịch vụ ngôn ngữ TypeScript/JavaScript** của
 * Monaco (mốc 5, mục 3) — dùng khi sinh viên luyện bài JavaScript.
 *
 * Xem giải thích đầy đủ ở `editor.worker.ts`: cần một tệp tương đối trong `src/` để
 * webpack tạo *worker chunk* (biên dịch + gộp) thay vì sao chép asset ESM thô.
 */
import 'monaco-editor/language/typescript/ts.worker.js';
