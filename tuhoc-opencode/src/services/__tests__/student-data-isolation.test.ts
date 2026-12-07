import { beforeEach, describe, expect, it } from 'vitest';
import { resetMockDb } from '@/services/mock/db';
import { __resetHydrationForTests } from '@/services/mock/ai.mock';
import { __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { getMockSession, mockAuthService } from '@/services/mock/auth.mock';
import { mockCodeService } from '@/services/mock/code.mock';
import { useAuthStore } from '@/stores/auth.store';
import { STORAGE_KEYS } from '@/lib/constants';
import { sessionStore } from '@/lib/storage';

/**
 * Mốc 8b.2e/2f — dữ liệu cá nhân và đáp án ẩn không được rò rỉ.
 *
 * - Sinh viên không nhận được test ẩn / lời giải từ bất kỳ API luyện code nào.
 * - Đăng xuất xoá phiên mock khỏi cả bộ nhớ và sessionStorage.
 */

const STUDENT = { code: '2300273', password: '123456' };

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetMockDb();
  __resetHydrationForTests();
  __resetLearningHydrationForTests();
});

function assertNoHiddenTestData(payload: unknown, path = 'root'): void {
  if (payload === null || payload === undefined) return;
  if (Array.isArray(payload)) {
    payload.forEach((item, index) => assertNoHiddenTestData(item, `${path}[${index}]`));
    return;
  }
  if (typeof payload !== 'object') return;

  for (const [key, value] of Object.entries(payload)) {
    /* Hợp đồng giữ đúng kiểu nhưng tuyệt đối không có nội dung lời giải. */
    if (key === 'solutionCode') {
      expect(value, `lời giải bị trả về tại ${path}.${key}`).toEqual([]);
      continue;
    }
    if (key === 'solutionApproach') {
      expect(value, `hướng giải bị trả về tại ${path}.${key}`).toBe('');
      continue;
    }
    expect(key, `không lộ khoá ${key} tại ${path}`).not.toMatch(/hiddenTests?|expectedOutputHidden/i);
    if (key === 'isHidden') {
      expect(value, `test ẩn bị trả về tại ${path}.${key}`).not.toBe(true);
    }
    assertNoHiddenTestData(value, `${path}.${key}`);
  }
}

describe('cách ly dữ liệu sinh viên (Mốc 8b)', () => {
  it('không trả test ẩn/lời giải qua listProblems, getProblem và submissions', async () => {
    const session = await mockAuthService.login(STUDENT);
    expect(session.user.role).toBe('student');

    const problems = await mockCodeService.listProblems();
    expect(problems.length).toBeGreaterThan(0);
    assertNoHiddenTestData(problems);
    for (const problem of problems.slice(0, 3)) {
      const detail = await mockCodeService.getProblem(problem.id);
      expect(detail.testCases.every((test) => test.isHidden === false)).toBe(true);
      assertNoHiddenTestData(detail);
    }

    const submissions = await mockCodeService.listRecentSubmissions(10);
    for (const submission of submissions) {
      for (const result of submission.results) {
        if (result.isHidden) {
          expect(result.input).toBeNull();
          expect(result.expectedOutput).toBeNull();
          expect(result.actualOutput).toBeNull();
        }
      }
      assertNoHiddenTestData(submission);
    }

    await expect(mockCodeService.getProblemForTeacher!(problems[0].id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('đăng xuất xoá phiên khỏi bộ nhớ và sessionStorage', async () => {
    const session = await mockAuthService.login(STUDENT);
    sessionStore.set(STORAGE_KEYS.mockSession, session);
    useAuthStore.setState({ user: session.user, status: 'authenticated', initialized: true });

    await useAuthStore.getState().logout();

    expect(getMockSession()).toBeNull();
    expect(sessionStore.get(STORAGE_KEYS.mockSession, null)).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });
});
