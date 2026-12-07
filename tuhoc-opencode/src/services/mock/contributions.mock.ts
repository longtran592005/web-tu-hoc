import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { AppError } from '@/lib/errors';
import { appendAuditLog } from '@/lib/audit-log';
import { db } from './db';
import { emitLearningEventFor, ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import { authorOf } from './data/community';
import type { Contribution } from '@/types';
import type { ContributionFilters, ContributionsService, ContributionReviewPayload, CreateContributionPayload } from '../contributions.service';

/**
 * Mock **đóng góp tài liệu** (mốc 6, mục 3b).
 *
 * Luồng: sinh viên nộp tài liệu → giảng viên duyệt (approve/revision/reject).
 * Khi được duyệt, **người đóng góp** cộng 40 XP (một lần cho mỗi tài liệu)
 * và nhận thông báo; bản ghi giữ nguyên trạng thái để Dashboard hiển thị.
 */

function findOrThrow(id: string): Contribution {
  ensureLearningHydrated();
  const contribution = db.contributions.find((item) => item.id === id);
  if (!contribution) throw AppError.notFound('Không tìm thấy đóng góp.');
  return contribution;
}

function requireReviewer(): void {
  const user = db.users.find((item) => item.id === db.currentUserId);
  if (!user || (user.role !== 'teacher' && user.role !== 'admin')) {
    throw AppError.forbidden('Chỉ giảng viên mới được duyệt đóng góp.');
  }
}

function blockSelfReview(contribution: Contribution): void {
  if (contribution.contributor.id === db.currentUserId) {
    throw AppError.forbidden('Người duyệt không được tự duyệt bài đóng góp của chính mình.');
  }
}

function notify(contribution: Contribution, title: string, body: string): void {
  db.notifications = [
    {
      id: makeId('noti'),
      userId: contribution.contributor.id,
      type: 'contribution-review',
      title,
      body,
      href: '/contribute',
      read: false,
      priority: 'normal',
      createdAt: new Date().toISOString(),
    },
    ...db.notifications,
  ];
}

export const mockContributionsService: ContributionsService = {
  async list(filters: ContributionFilters): Promise<Contribution[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    let items = [...db.contributions];
    if (filters.status === 'mine') {
      items = items.filter((item) => item.contributor.id === db.currentUserId);
    } else if (filters.status && filters.status !== 'all') {
      items = items.filter((item) => item.status === filters.status);
    }
    if (filters.courseId && filters.courseId !== 'all') {
      items = items.filter((item) => item.courseId === filters.courseId);
    }
    /* Chưa duyệt mới nhất trước; đã duyệt theo Rating */
    return items.sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  },

  async create(payload: CreateContributionPayload): Promise<Contribution> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    if (payload.title.trim().length < 10) throw AppError.validation('Tiêu đề tài liệu cần ít nhất 10 ký tự.');
    if (!payload.fileUrl?.trim() && !payload.externalUrl?.trim()) {
      throw AppError.validation('Hãy thêm tệp hoặc đường dẫn tài liệu.');
    }
    const course = db.courses.find((item) => item.id === payload.courseId);
    const now = new Date().toISOString();
    const contribution: Contribution = {
      id: makeId('ctr'),
      documentId: `ctr_${Date.now().toString(36)}_doc`,
      title: payload.title.trim(),
      description: payload.description,
      courseId: payload.courseId,
      courseName: course?.name ?? 'Môn học',
      contributor: authorOf(db.currentUserId),
      resourceType: payload.resourceType,
      fileUrl: payload.fileUrl,
      externalUrl: payload.externalUrl,
      status: 'pending',
      averageRating: 0,
      ratingCount: 0,
      downloadCount: 0,
      createdAt: now,
      reportedCount: 0,
      tags: payload.tags,
    };
    db.contributions = [contribution, ...db.contributions];
    emitLearningEventFor('contribution-submitted', { itemId: contribution.id, courseId: payload.courseId });
    persistLearning();
    return contribution;
  },

  async rate(contributionId: string, stars: number): Promise<Contribution> {
    await mockDelay(MOCK_LATENCY.fast);
    const contribution = findOrThrow(contributionId);
    if (contribution.status !== 'approved') throw AppError.validation('Chỉ được chấm điểm đóng góp đã được duyệt.');
    if (stars < 1 || stars > 5) throw AppError.validation('Điểm đánh giá từ 1 đến 5 sao.');
    const hadRated = contribution.myRating !== undefined;
    contribution.myRating = stars;
    contribution.ratingCount = hadRated ? contribution.ratingCount : contribution.ratingCount + 1;
    const total = contribution.averageRating * (contribution.ratingCount - (hadRated ? 1 : 0)) + stars;
    contribution.averageRating = Math.round((total / contribution.ratingCount) * 10) / 10;
    persistLearning();
    return contribution;
  },

  async approve(contributionId: string, payload?: ContributionReviewPayload): Promise<Contribution> {
    await mockDelay(MOCK_LATENCY.fast);
    const contribution = findOrThrow(contributionId);
    requireReviewer();
    blockSelfReview(contribution);
    if (contribution.status !== 'pending' && contribution.status !== 'revision-requested') {
      throw AppError.validation('Đóng góp này đã được xử lý.');
    }
    const firstApproval = contribution.status === 'pending';
    contribution.status = 'approved';
    contribution.reviewedBy = authorOf(db.currentUserId);
    contribution.reviewedAt = new Date().toISOString();
    contribution.reviewNote = payload?.note;

    if (firstApproval) {
      emitLearningEventFor('contribution-approved', { itemId: contribution.id, courseId: contribution.courseId }, { userId: contribution.contributor.id });
    }
    notify(contribution, 'Đóng góp được duyệt', `Tài liệu "${contribution.title}" vừa được duyệt — cộng 40 XP.`);

    const reviewer = db.users.find((u) => u.id === db.currentUserId)!;
    appendAuditLog(
      { id: reviewer.id, name: reviewer.fullName, role: reviewer.role },
      'approve-contribution',
      { type: 'contribution', id: contribution.id, label: contribution.title },
      `Duyệt đóng góp "${contribution.title}" của ${contribution.contributor.fullName}.`,
    );

    persistLearning();
    return contribution;
  },

  async requestRevision(contributionId: string, payload: ContributionReviewPayload): Promise<Contribution> {
    await mockDelay(MOCK_LATENCY.fast);
    const contribution = findOrThrow(contributionId);
    requireReviewer();
    blockSelfReview(contribution);
    if (!payload.note?.trim()) throw AppError.validation('Hãy ghi rõ cần chỉnh sửa gì.');
    contribution.status = 'revision-requested';
    contribution.reviewedBy = authorOf(db.currentUserId);
    contribution.reviewedAt = new Date().toISOString();
    contribution.reviewNote = payload.note;
    notify(contribution, 'Cần chỉnh sửa', `Nhà duyệt yêu cầu chỉnh sửa: ${payload.note}`);

    const reviewer = db.users.find((u) => u.id === db.currentUserId)!;
    appendAuditLog(
      { id: reviewer.id, name: reviewer.fullName, role: reviewer.role },
      'request-revision',
      { type: 'contribution', id: contribution.id, label: contribution.title },
      `Yêu cầu chỉnh sửa "${contribution.title}": ${payload.note}`,
    );

    persistLearning();
    return contribution;
  },

  async reject(contributionId: string, payload: ContributionReviewPayload): Promise<Contribution> {
    await mockDelay(MOCK_LATENCY.fast);
    const contribution = findOrThrow(contributionId);
    requireReviewer();
    blockSelfReview(contribution);
    contribution.status = 'rejected';
    contribution.reviewedBy = authorOf(db.currentUserId);
    contribution.reviewedAt = new Date().toISOString();
    contribution.reviewNote = payload.note ?? 'Không đủ điều kiện đăng trên thư viện dùng chung.';
    db.moderationReports = [
      {
        id: makeId('rep'),
        targetId: contribution.id,
        targetType: 'contribution',
        reason: 'copyright',
        description: contribution.reviewNote,
        reporter: authorOf(db.currentUserId),
        targetTitle: contribution.title,
        createdAt: new Date().toISOString(),
        status: 'resolved',
        handledBy: contribution.reviewedBy.fullName,
        resolutionNote: 'Đã từ chối và xoá khỏi hàng chờ.',
      },
      ...db.moderationReports,
    ];
    notify(contribution, 'Đóng góp bị từ chối', `Tài liệu "${contribution.title}" không được duyệt: ${contribution.reviewNote}`);

    const reviewer = db.users.find((u) => u.id === db.currentUserId)!;
    appendAuditLog(
      { id: reviewer.id, name: reviewer.fullName, role: reviewer.role },
      'reject-contribution',
      { type: 'contribution', id: contribution.id, label: contribution.title },
      `Từ chối đóng góp "${contribution.title}": ${contribution.reviewNote}`,
    );

    persistLearning();
    return contribution;
  },
};
