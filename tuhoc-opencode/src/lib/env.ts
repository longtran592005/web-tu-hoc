/**
 * Truy cập biến môi trường tập trung.
 * Mọi biến phải có tiền tố NEXT_PUBLIC_ để dùng được ở phía client.
 */

function toBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return value === 'true' || value === '1';
}

function toNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  /** true = chạy hoàn toàn bằng mock (không cần backend) */
  useMock: toBool(process.env.NEXT_PUBLIC_USE_MOCK, true),
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api/v1').replace(/\/$/, ''),
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? 'AI Learning Hub',
  defaultLocale: (process.env.NEXT_PUBLIC_DEFAULT_LOCALE ?? 'vi') as 'vi' | 'en',
  /** Số phút không tương tác trước khi hỏi "Bạn còn đang học không?" */
  idleTimeoutMinutes: toNumber(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES, 5),
  /** Ngưỡng % vùng đã xem để cho phép đánh dấu hoàn thành */
  completionThreshold: toNumber(process.env.NEXT_PUBLIC_COMPLETION_THRESHOLD, 80),
  /** Chu kỳ gửi heartbeat ghi nhận thời gian học (giây) */
  heartbeatIntervalSeconds: toNumber(process.env.NEXT_PUBLIC_HEARTBEAT_INTERVAL_SECONDS, 15),
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV === 'development',
} as const;

export type AppEnv = typeof env;
