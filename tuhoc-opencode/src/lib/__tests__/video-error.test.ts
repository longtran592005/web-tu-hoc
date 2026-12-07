import { describe, expect, it } from 'vitest';
import { isAutoplayBlocked, mapVideoErrorMessage } from '../video-error';

describe('video-error mapping & classification', () => {
  const dummyT = (key: string) => `translated:${key}`;

  it('xem autoplay-blocked là trạng thái chờ thao tác, KHÔNG trả về chuỗi lỗi (null)', () => {
    expect(isAutoplayBlocked('autoplay-blocked')).toBe(true);
    expect(isAutoplayBlocked('NotAllowedError: play() failed')).toBe(true);
    expect(isAutoplayBlocked('user-gesture-required')).toBe(true);
    expect(mapVideoErrorMessage('autoplay-blocked', dummyT)).toBeNull();
    expect(mapVideoErrorMessage('NotAllowedError', dummyT)).toBeNull();
  });

  it('xem chuỗi rỗng hoặc undefined/null là không có lỗi', () => {
    expect(mapVideoErrorMessage(null, dummyT)).toBeNull();
    expect(mapVideoErrorMessage(undefined, dummyT)).toBeNull();
    expect(isAutoplayBlocked(null)).toBe(false);
  });

  it('ánh xạ mã lỗi YouTube 2 sang errorInvalidParam', () => {
    expect(mapVideoErrorMessage(2, dummyT)).toBe('translated:errorInvalidParam');
    expect(mapVideoErrorMessage('youtube-invalid-param', dummyT)).toBe('translated:errorInvalidParam');
  });

  it('ánh xạ mã lỗi YouTube 5 sang errorHtml5', () => {
    expect(mapVideoErrorMessage(5, dummyT)).toBe('translated:errorHtml5');
    expect(mapVideoErrorMessage('youtube-html5-error', dummyT)).toBe('translated:errorHtml5');
  });

  it('ánh xạ mã lỗi YouTube 100 sang errorNotFound', () => {
    expect(mapVideoErrorMessage(100, dummyT)).toBe('translated:errorNotFound');
    expect(mapVideoErrorMessage('youtube-video-not-found', dummyT)).toBe('translated:errorNotFound');
  });

  it('ánh xạ mã lỗi YouTube 101/150 sang errorNotEmbeddable', () => {
    expect(mapVideoErrorMessage(101, dummyT)).toBe('translated:errorNotEmbeddable');
    expect(mapVideoErrorMessage(150, dummyT)).toBe('translated:errorNotEmbeddable');
    expect(mapVideoErrorMessage('youtube-not-embeddable', dummyT)).toBe('translated:errorNotEmbeddable');
  });

  it('ánh xạ mã lỗi YouTube 153 sang errorOrigin', () => {
    expect(mapVideoErrorMessage(153, dummyT)).toBe('translated:errorOrigin');
    expect(mapVideoErrorMessage('youtube-origin-error', dummyT)).toBe('translated:errorOrigin');
  });

  it('ánh xạ timeout sang errorTimeout', () => {
    expect(mapVideoErrorMessage('youtube-timeout', dummyT)).toBe('translated:errorTimeout');
    expect(mapVideoErrorMessage('timeout', dummyT)).toBe('translated:errorTimeout');
  });

  it('ánh xạ file-load-failed sang errorFileLoad', () => {
    expect(mapVideoErrorMessage('file-load-failed', dummyT)).toBe('translated:errorFileLoad');
  });

  it('lỗi kỹ thuật không rõ chuyển sang errorGeneral thân thiện, không lộ mã thô', () => {
    expect(mapVideoErrorMessage('unknown_error_xyz', dummyT)).toBe('translated:errorGeneral');
    expect(mapVideoErrorMessage(999, dummyT)).toBe('translated:errorGeneral');
  });
});
