import { env } from '@/lib/env';
import { http } from './http-client';
import { mockContributionsService } from './mock/contributions.mock';
import type { Contribution } from '@/types';

export interface ContributionFilters {
  status?: Contribution['status'] | 'all' | 'mine';
  courseId?: string | 'all';
}

export interface CreateContributionPayload {
  title: string;
  description: string;
  courseId: string;
  resourceType: string;
  tags: string[];
  fileUrl?: string;
  externalUrl?: string;
}

export interface ContributionReviewPayload {
  note?: string;
}

export interface ContributionsService {
  list(filters: ContributionFilters): Promise<Contribution[]>;
  create(payload: CreateContributionPayload): Promise<Contribution>;
  rate(contributionId: string, stars: number): Promise<Contribution>;
  /** Giảng viên duyệt — cộng XP cho người đóng góp (mục 1) */
  approve(contributionId: string, payload?: ContributionReviewPayload): Promise<Contribution>;
  /** Giảng viên yêu cầu chỉnh sửa */
  requestRevision(contributionId: string, payload: ContributionReviewPayload): Promise<Contribution>;
  /** Giảng viên từ chối */
  reject(contributionId: string, payload: ContributionReviewPayload): Promise<Contribution>;
}

export const httpContributionsService: ContributionsService = {
  list: (filters) => http.get<Contribution[]>('/contributions', { query: { ...filters } }),
  create: (payload) => http.post<Contribution>('/contributions', payload),
  rate: (contributionId, stars) => http.post<Contribution>(`/contributions/${contributionId}/rate`, { stars }),
  approve: (contributionId, payload) => http.post<Contribution>(`/contributions/${contributionId}/approve`, payload),
  requestRevision: (contributionId, payload) => http.post<Contribution>(`/contributions/${contributionId}/revision`, payload),
  reject: (contributionId, payload) => http.post<Contribution>(`/contributions/${contributionId}/reject`, payload),
};

export const contributionsService: ContributionsService = env.useMock ? mockContributionsService : httpContributionsService;

export { mockContributionsService };
