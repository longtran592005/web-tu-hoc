/**
 * Lớp lỗi chuẩn hoá của ứng dụng + tiện ích chuyển đổi.
 */

export type AppErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'SESSION_LOCKED'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'NOT_IMPLEMENTED'
  | 'SERVER_ERROR'
  | 'UNKNOWN';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: AppErrorCode, message: string, status = 400, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }

  static unauthorized(message = 'Phiên đăng nhập đã hết hạn.') {
    return new AppError('UNAUTHORIZED', message, 401);
  }

  static forbidden(message = 'Bạn không có quyền thực hiện hành động này.') {
    return new AppError('FORBIDDEN', message, 403);
  }

  static notFound(message = 'Không tìm thấy dữ liệu.') {
    return new AppError('NOT_FOUND', message, 404);
  }

  static validation(message = 'Dữ liệu không hợp lệ.', details?: Record<string, unknown>) {
    return new AppError('VALIDATION_ERROR', message, 422, details);
  }

  static quota(message = 'Bạn đã dùng hết lượt AI hôm nay.') {
    return new AppError('QUOTA_EXCEEDED', message, 429);
  }

  static network(message = 'Không thể kết nối tới máy chủ.') {
    return new AppError('NETWORK_ERROR', message, 0);
  }

  static server(message = 'Máy chủ gặp lỗi. Vui lòng thử lại sau.') {
    return new AppError('SERVER_ERROR', message, 500);
  }

  static unknown(message = 'Đã xảy ra lỗi không xác định.') {
    return new AppError('UNKNOWN', message, 500);
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Chuyển mọi giá trị lỗi thành AppError */
export function normalizeError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (error instanceof TypeError) {
    return AppError.network('Không thể kết nối tới máy chủ. Kiểm tra kết nối mạng của bạn.');
  }
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return new AppError('TIMEOUT', 'Yêu cầu đã bị huỷ.', 499);
    }
    return new AppError('UNKNOWN', error.message);
  }
  return AppError.unknown();
}

/** Thông báo thân thiện hiển thị cho người dùng */
export function getErrorMessage(error: unknown): string {
  return normalizeError(error).message;
}

/** Khoá i18n tương ứng với lỗi (dùng khi cần dịch) */
export function getErrorI18nKey(error: unknown): string {
  const code = normalizeError(error).code;
  return `errors.${code.toLowerCase().replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}`;
}

export function mapHttpStatusToCode(status: number): AppErrorCode {
  switch (status) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 422:
      return 'VALIDATION_ERROR';
    case 423:
      return 'SESSION_LOCKED';
    case 429:
      return 'RATE_LIMITED';
    case 501:
      return 'NOT_IMPLEMENTED';
    default:
      return status >= 500 ? 'SERVER_ERROR' : 'UNKNOWN';
  }
}
