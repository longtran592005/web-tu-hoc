import { describe, expect, it } from 'vitest';
import { parseYouTubeUrl, youTubeEmbedUrl, youTubeThumbnail } from '../media-url';

describe('parseYouTubeUrl', () => {
  it('trích xuất đúng từ URL chuẩn watch?v=', () => {
    const res = parseYouTubeUrl('https://www.youtube.com/watch?v=zOjov-2OZ0E');
    expect(res).toEqual({ videoId: 'zOjov-2OZ0E', playlistId: undefined, startSeconds: undefined });
  });

  it('trích xuất đúng từ URL rút gọn youtu.be/', () => {
    const res = parseYouTubeUrl('https://youtu.be/zOjov-2OZ0E');
    expect(res).toEqual({ videoId: 'zOjov-2OZ0E', playlistId: undefined, startSeconds: undefined });
  });

  it('trích xuất đúng từ URL playlist thuần', () => {
    const res = parseYouTubeUrl('https://www.youtube.com/playlist?list=PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz');
    expect(res).toEqual({ playlistId: 'PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz', startSeconds: undefined });
  });

  it('trích xuất đúng từ URL video nằm trong playlist', () => {
    const res = parseYouTubeUrl(
      'https://www.youtube.com/watch?v=zOjov-2OZ0E&list=PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz',
    );
    expect(res).toEqual({
      videoId: 'zOjov-2OZ0E',
      playlistId: 'PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz',
      startSeconds: undefined,
    });
  });

  it('trích xuất đúng từ URL embed kèm thời gian t=90s', () => {
    const res = parseYouTubeUrl('https://www.youtube.com/embed/zOjov-2OZ0E?t=90s');
    expect(res).toEqual({
      videoId: 'zOjov-2OZ0E',
      playlistId: undefined,
      startSeconds: 90,
    });
  });

  it('trích xuất đúng thời gian t dạng 1m30s và 1h2m3s', () => {
    const res1 = parseYouTubeUrl('https://www.youtube.com/watch?v=zOjov-2OZ0E&t=1m30s');
    expect(res1?.startSeconds).toBe(90);

    const res2 = parseYouTubeUrl('https://www.youtube.com/watch?v=zOjov-2OZ0E&t=1h2m3s');
    expect(res2?.startSeconds).toBe(3723);
  });

  it('trích xuất từ shorts và live', () => {
    const resShorts = parseYouTubeUrl('https://www.youtube.com/shorts/zOjov-2OZ0E');
    expect(resShorts?.videoId).toBe('zOjov-2OZ0E');

    const resLive = parseYouTubeUrl('https://www.youtube.com/live/zOjov-2OZ0E');
    expect(resLive?.videoId).toBe('zOjov-2OZ0E');
  });

  it('nhận diện videoId 11 ký tự dán trực tiếp', () => {
    const res = parseYouTubeUrl('zOjov-2OZ0E');
    expect(res?.videoId).toBe('zOjov-2OZ0E');
  });

  it('từ chối URL không phải YouTube (chống SSRF)', () => {
    expect(parseYouTubeUrl('https://attacker.com/watch?v=zOjov-2OZ0E')).toBeNull();
    expect(parseYouTubeUrl('http://127.0.0.1:8080/watch?v=zOjov-2OZ0E')).toBeNull();
    expect(parseYouTubeUrl('')).toBeNull();
  });
});

describe('youTubeEmbedUrl', () => {
  it('tạo đúng URL nhúng có enablejsapi và origin', () => {
    const embed = youTubeEmbedUrl('zOjov-2OZ0E', { startSeconds: 45 });
    expect(embed).toContain('https://www.youtube.com/embed/zOjov-2OZ0E?');
    expect(embed).toContain('enablejsapi=1');
    expect(embed).toContain('start=45');
    expect(embed).toContain('rel=0');
  });

  it('tạo đúng URL nhúng cho playlist thuần', () => {
    const embed = youTubeEmbedUrl(undefined, { playlistId: 'PL1234567890' });
    expect(embed).toContain('https://www.youtube.com/embed/videoseries?');
    expect(embed).toContain('list=PL1234567890');
  });
});

describe('youTubeThumbnail', () => {
  it('trả về URL ảnh hqdefault và maxresdefault', () => {
    expect(youTubeThumbnail('zOjov-2OZ0E')).toBe('https://i.ytimg.com/vi/zOjov-2OZ0E/hqdefault.jpg');
    expect(youTubeThumbnail('zOjov-2OZ0E', 'max')).toBe('https://i.ytimg.com/vi/zOjov-2OZ0E/maxresdefault.jpg');
  });
});
