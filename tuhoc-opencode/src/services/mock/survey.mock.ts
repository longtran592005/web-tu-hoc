import { AppError } from '@/lib/errors';
import { can } from '@/lib/permissions';
import { buildSusSubmission, isValidSusResponses } from '@/lib/sus';
import { mockDelay, MOCK_LATENCY } from './mock-utils';
import { db } from './db';
import {
  clearAllSusSnapshots,
  loadAllSusSnapshots,
  loadSusSnapshot,
  saveSusSnapshot,
  type PersistedSusSnapshot,
} from './persistence';
import type { AuthUser, SusSummary, SusSubmission } from '@/types';

function currentUser(): AuthUser {
  return db.users.find((user) => user.id === db.currentUserId) ?? db.users[0]!;
}

function toSubmission(snapshot: PersistedSusSnapshot): SusSubmission {
  return buildSusSubmission({
    userId: snapshot.userId,
    fullName: snapshot.fullName,
    role: snapshot.role,
    responses: snapshot.responses,
    comment: snapshot.comment,
    submittedAt: snapshot.submittedAt,
  });
}

/**
 * **KHẢO SÁT KHẢ NĂNG SỬ DỤNG — SUS** (mốc 7a).
 *
 * Mỗi tài khoản trả 1 lần (nộp lại sẽ ghi đè — cập nhật lần cuối). Điểm SUS tính
 * lại bằng `scoreSus` chuẩn, không tin điểm do client gửi.
 */
export const mockSurveyService = {
  async submitSus(payload: { responses: number[]; comment?: string }): Promise<SusSubmission> {
    await mockDelay(MOCK_LATENCY.fast);
    if (!can(currentUser().role, 'survey:submit-sus')) {
      throw AppError.forbidden('Tài khoản này không có quyền gửi khảo sát.');
    }
    if (!isValidSusResponses(payload.responses)) {
      throw AppError.validation('Xin 1–5 cho mỗi mục và đủ 10 mục của SUS.');
    }
    const user = currentUser();
    const snapshot: PersistedSusSnapshot = {
      version: 1,
      userId: user.id,
      fullName: user.fullName,
      role: user.role,
      responses: [...payload.responses],
      comment: payload.comment,
      submittedAt: new Date().toISOString(),
    };
    saveSusSnapshot(snapshot);
    return toSubmission(snapshot);
  },

  /** Đáp án SUS của tài khoản hiện tại (hoặc null nếu chưa trả) */
  async getMySus(): Promise<SusSubmission | null> {
    await mockDelay(MOCK_LATENCY.instant);
    const snapshot = loadSusSnapshot(db.currentUserId);
    return snapshot ? toSubmission(snapshot) : null;
  },

  /** Tổng hợp SUS toàn trường (chỉ admin — `survey:manage-sus`) */
  async getInstitutionSusSummary(): Promise<SusSummary> {
    await mockDelay(MOCK_LATENCY.normal);
    if (!can(currentUser().role, 'survey:manage-sus')) {
      throw AppError.forbidden('Chỉ admin được xem tổng hợp SUS toàn trường.');
    }
    const snapshots = loadAllSusSnapshots();
    const submissions = snapshots.map(toSubmission);
    const count = submissions.length;
    const averageByQuestion = Array.from({ length: 10 }, (_, index) =>
      count === 0
        ? 0
        : Number(
            (submissions.reduce((sum, item) => sum + item.responses[index]!, 0) / count).toFixed(2),
          ),
    );
    /** "Thuận" (favorable): mục lẻ đáp án ≥ 4; mục chẵn đáp án ≤ 2 (chuẩn SUS) */
    const favorablePercentByItem = Array.from({ length: 10 }, (_, index) =>
      count === 0
        ? 0
        : Number(
            (
              (submissions.filter((item) => {
                const value = item.responses[index]!;
                return (index + 1) % 2 === 1 ? value >= 4 : value <= 2;
              }).length /
                count) *
              100
            ).toFixed(1),
          ),
    );
    const top = [...submissions]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => ({ userId: item.userId, fullName: item.fullName, role: item.role, score: item.score }));

    return {
      submissionCount: count,
      averageScore: count > 0 ? Number((submissions.reduce((sum, item) => sum + item.score, 0) / count).toFixed(1)) : null,
      averageByQuestion,
      favorablePercentByItem,
      top,
      updatedAt: submissions.map((item) => item.submittedAt).sort().at(-1) ?? null,
    };
  },
};

/** Xoá toàn bộ khảo sát demo (đặt lại dữ liệu demo) */
export function resetSusDemoData(): void {
  clearAllSusSnapshots();
}
