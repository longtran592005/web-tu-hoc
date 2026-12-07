import { env } from '@/lib/env';
import { http } from './http-client';
import { mockDashboardService } from './mock/dashboard.mock';
import type { DashboardSummary, WeeklyStudyComparison } from '@/types';

/**
 * Hợp đồng REST của module tổng quan (Dashboard).
 *
 * Backend nên trả sẵn một payload tổng hợp để trang chủ chỉ cần một request,
 * tránh nhiều lượt gọi song song khi vừa đăng nhập.
 */
export interface DashboardService {
  /** Toàn bộ dữ liệu trang tổng quan của người dùng đang đăng nhập */
  getSummary(): Promise<DashboardSummary>;
  /** So sánh tuần này với tuần trước (dùng cho biểu đồ và nhận xét) */
  getWeeklyComparison(): Promise<WeeklyStudyComparison>;
}

export const httpDashboardService: DashboardService = {
  getSummary: () => http.get<DashboardSummary>('/dashboard/summary'),
  getWeeklyComparison: () => http.get<WeeklyStudyComparison>('/dashboard/study-comparison'),
};

export const dashboardService: DashboardService = env.useMock ? mockDashboardService : httpDashboardService;

export { mockDashboardService };
