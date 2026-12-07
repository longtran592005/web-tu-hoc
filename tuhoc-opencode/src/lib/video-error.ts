/**
 * Ánh xạ mã lỗi và trạng thái trình phát video sang thông báo thân thiện cho người dùng.
 *
 * Quy tắc:
 * - "autoplay-blocked" là trạng thái tương tác ("Chờ người dùng bấm phát"), KHÔNG phải lỗi.
 *   Hàm `mapVideoErrorMessage` trả về `null` cho trường hợp này để không hiển thị toast lỗi sai lệch.
 * - Các mã lỗi YouTube IFrame API (2, 5, 100, 101, 150, 153) và timeout được chuyển thành
 *   thông báo tiếng Việt/Anh dễ hiểu.
 * - Chi tiết kỹ thuật được ghi vào console.log/warn.
 */

export function isAutoplayBlocked(reason?: string | number | null): boolean {
  if (reason === undefined || reason === null) return false;
  const normalized = String(reason).toLowerCase();
  return (
    normalized.includes('autoplay-blocked') ||
    normalized.includes('notallowederror') ||
    normalized.includes('user-gesture') ||
    normalized.includes('interact') ||
    normalized.includes('gesture')
  );
}

export function mapVideoErrorMessage(
  reason: string | number | undefined | null,
  t: (key: string, values?: Record<string, string | number>) => string,
): string | null {
  if (reason === undefined || reason === null) return null;

  const codeStr = String(reason).trim();

  // "autoplay-blocked" KHÔNG phải là lỗi hiển thị toast cho người dùng
  if (isAutoplayBlocked(codeStr)) {
    return null;
  }

  // YouTube codes & strings
  if (codeStr === '2' || codeStr === 'youtube-invalid-param') {
    return t('errorInvalidParam');
  }
  if (codeStr === '5' || codeStr === 'youtube-html5-error') {
    return t('errorHtml5');
  }
  if (codeStr === '100' || codeStr === 'youtube-video-not-found') {
    return t('errorNotFound');
  }
  if (codeStr === '101' || codeStr === '150' || codeStr === 'youtube-not-embeddable') {
    return t('errorNotEmbeddable');
  }
  if (codeStr === '153' || codeStr === 'youtube-origin-error') {
    return t('errorOrigin');
  }
  if (codeStr === 'youtube-timeout' || codeStr === 'timeout') {
    return t('errorTimeout');
  }
  if (codeStr === 'file-load-failed') {
    return t('errorFileLoad');
  }

  // Fallback chung: không để lọt chuỗi kỹ thuật thô ra giao diện người dùng
  return t('errorGeneral');
}
