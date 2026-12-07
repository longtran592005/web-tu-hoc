/**
 * Kiểu dữ liệu dùng chung cho toàn bộ ứng dụng.
 */

export type ID = string;

/** Chuỗi ngày giờ theo ISO 8601, ví dụ: 2026-03-14T08:30:00.000Z */
export type ISODateString = string;

/** Chuỗi ngày dạng yyyy-MM-dd (dùng cho thống kê theo ngày) */
export type DateString = string;

/** Chuỗi giờ dạng HH:mm:ss (dùng cho mốc thời gian video) */
export type TimeCode = string;

export type SortDirection = 'asc' | 'desc';

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedQuery extends PaginationParams {
  search?: string;
  sortBy?: string;
  sortDir?: SortDirection;
}

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type ResourceType = 'pdf' | 'slide' | 'docx' | 'pptx' | 'video' | 'youtube' | 'article' | 'link';

export type LearningResourceType = 'document' | 'video' | 'quiz' | 'flashcard-deck' | 'code-problem' | 'essay';

/** Trạng thái xử lý AI của tài liệu (đồng bộ với hợp đồng API) */
export type ProcessingStage = 'queued' | 'extracting' | 'embedding' | 'ready' | 'failed';

export interface ProcessingState {
  stage: ProcessingStage;
  progress: number;
  updatedAt: ISODateString;
  message?: string;
}

export interface SelectOption<T extends string = string> {
  label: string;
  value: T;
  description?: string;
  disabled?: boolean;
}

export interface DateRange {
  from: ISODateString | null;
  to: ISODateString | null;
}

/** Lỗi trả về từ tầng API (đã chuẩn hoá) */
export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  status?: number;
}

/** Bao dữ liệu trả về của backend thật */
export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: ApiErrorPayload;
  meta?: Record<string, unknown>;
}

export type Nullable<T> = T | null;

export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

/** Một mục trong sidebar / bottom navigation */
export interface NavItem {
  key: string;
  labelKey: string;
  href: string;
  icon: string;
  roles: Array<'student' | 'teacher' | 'admin'>;
  badgeKey?: string;
  /** 'ready' = đã có trong bản dựng này, 'planned' = sẽ bổ sung ở mốc sau */
  status: 'ready' | 'planned';
  milestone?: number;
  exact?: boolean;
  children?: NavItem[];
}

export interface NavSection {
  key: string;
  labelKey: string;
  items: NavItem[];
}
