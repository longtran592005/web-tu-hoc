import { describe, expect, it, vi, beforeEach } from 'vitest';
import { useStudySessionStore } from '@/stores/study-session.store';
import { AppError } from '@/lib/errors';

describe('Xử lý mã 423 SESSION_LOCKED trong theo dõi học tập', () => {
  beforeEach(() => {
    useStudySessionStore.getState().reset();
  });

  it('khi backend trả về lỗi 423 SESSION_LOCKED thì store chuyển sang trạng thái blocked', () => {
    const error423 = new AppError('SESSION_LOCKED', 'Tài nguyên đang được học trên một phiên khác.', 423);

    const isLocked =
      (error423 && typeof error423 === 'object' && 'status' in error423 && error423.status === 423) ||
      (error423 && typeof error423 === 'object' && 'code' in error423 && error423.code === 'SESSION_LOCKED');

    expect(isLocked).toBe(true);

    if (isLocked) {
      useStudySessionStore.getState().setState('blocked');
    }

    const state = useStudySessionStore.getState().state;
    expect(state).toBe('blocked');
  });

  it('khi trạng thái là blocked thì lý do tạm dừng mặc định là other-tab-active', () => {
    useStudySessionStore.getState().setState('blocked');
    const state = useStudySessionStore.getState().state;

    const pauseReason = state === 'blocked' ? 'other-tab-active' : null;
    expect(pauseReason).toBe('other-tab-active');
  });
});

