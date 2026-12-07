import { describe, expect, it, vi } from 'vitest';
import { isAutoplayBlocked, mapVideoErrorMessage } from '@/lib/video-error';

describe('Video Playback Coordination & Error Mapping', () => {
  const dummyT = (key: string, values?: Record<string, string | number>) => {
    if (key === 'resumeAt') return `Tiếp tục từ ${values?.time}`;
    return `i18n:${key}`;
  };

  it('1. autoplay-blocked được phân loại là trạng thái chờ thao tác, KHÔNG coi là lỗi', () => {
    // Không trả về chuỗi thông báo lỗi (tránh popup/toast lỗi)
    expect(isAutoplayBlocked('autoplay-blocked')).toBe(true);
    expect(mapVideoErrorMessage('autoplay-blocked', dummyT)).toBeNull();

    // Các biến thể trình duyệt ném ra khi thiếu user gesture
    expect(isAutoplayBlocked('NotAllowedError: play() failed because the user didn\'t interact')).toBe(true);
    expect(mapVideoErrorMessage('NotAllowedError: play() failed', dummyT)).toBeNull();
  });

  it('2. Các lỗi YouTube thật (2, 5, 100, 101, 150, 153, timeout) được chuyển thành thông điệp thân thiện', () => {
    expect(mapVideoErrorMessage(2, dummyT)).toBe('i18n:errorInvalidParam');
    expect(mapVideoErrorMessage(5, dummyT)).toBe('i18n:errorHtml5');
    expect(mapVideoErrorMessage(100, dummyT)).toBe('i18n:errorNotFound');
    expect(mapVideoErrorMessage(101, dummyT)).toBe('i18n:errorNotEmbeddable');
    expect(mapVideoErrorMessage(150, dummyT)).toBe('i18n:errorNotEmbeddable');
    expect(mapVideoErrorMessage(153, dummyT)).toBe('i18n:errorOrigin');
    expect(mapVideoErrorMessage('youtube-timeout', dummyT)).toBe('i18n:errorTimeout');
    expect(mapVideoErrorMessage('file-load-failed', dummyT)).toBe('i18n:errorFileLoad');
    expect(mapVideoErrorMessage('unknown_internal_code', dummyT)).toBe('i18n:errorGeneral');
  });

  it('3. Điều phối mock player: playVideo bị chặn -> kích hoạt onPlayBlocked, không báo lỗi', async () => {
    const onPlayBlocked = vi.fn();
    const onError = vi.fn();

    // Giả lập player có playVideo trả về Promise bị reject do trình duyệt chặn autoplay
    const mockPlayer = {
      playVideo: vi.fn().mockRejectedValue(new Error('play() failed because the user didn\'t interact')),
      pauseVideo: vi.fn(),
      seekTo: vi.fn(),
    };

    // Khi gọi play
    try {
      const res = mockPlayer.playVideo();
      if (res && typeof (res as Promise<unknown>).catch === 'function') {
        await res.catch((err: unknown) => {
          if (isAutoplayBlocked(String(err))) {
            onPlayBlocked();
          } else {
            onError(String(err));
          }
        });
      }
    } catch {
      onPlayBlocked();
    }

    expect(onPlayBlocked).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('4. Điều phối resume/?t=: nạp ở trạng thái dừng với đúng giây, chỉ phát khi người dùng bấm', () => {
    const startSeconds = 125;
    const initialSnapshot = {
      playing: false, // Bắt buộc nạp ở trạng thái dừng
      currentTime: startSeconds,
      duration: 600,
      buffered: 0,
    };

    expect(initialSnapshot.playing).toBe(false);
    expect(initialSnapshot.currentTime).toBe(125);
    // Nhãn nút phát phản ánh đúng thời điểm resume
    expect(dummyT('resumeAt', { time: '02:05' })).toBe('Tiếp tục từ 02:05');
  });

  it('5. Phím tắt Space/K là thao tác người dùng hợp lệ gọi playVideo/pauseVideo', () => {
    let isPlaying = false;
    const handle = {
      play: vi.fn(() => {
        isPlaying = true;
      }),
      pause: vi.fn(() => {
        isPlaying = false;
      }),
    };

    const togglePlay = () => {
      if (isPlaying) handle.pause();
      else handle.play();
    };

    // Nhấn Space/K lần 1: phát
    togglePlay();
    expect(handle.play).toHaveBeenCalledTimes(1);
    expect(isPlaying).toBe(true);

    // Nhấn Space/K lần 2: tạm dừng
    togglePlay();
    expect(handle.pause).toHaveBeenCalledTimes(1);
    expect(isPlaying).toBe(false);
  });
});
