'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Captions, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PlayerHandle, PlayerSnapshot } from './youtube-player';

export interface FilePlayerProps {
  src: string;
  subtitleUrl?: string;
  poster?: string;
  startSeconds: number;
  rate: number;
  muted: boolean;
  volume: number;
  onReady: (handle: PlayerHandle) => void;
  onSnapshot: (snapshot: PlayerSnapshot) => void;
  onError: (message: string) => void;
}

/**
 * Trình phát video tệp (mp4/webm) dùng thẻ `<video>` thuần + điều khiển tùy biến.
 *
 * Hỗ trợ phụ đề .vtt/.srt (đã chuyển sẵn sang .vtt), đọc thời gian phát thật để
 * tính thời gian học, và ghi nhận vùng đã xem qua `onSnapshot`.
 */
export function FilePlayer({
  src,
  subtitleUrl,
  poster,
  startSeconds,
  rate,
  muted,
  volume,
  onReady,
  onSnapshot,
  onError,
}: FilePlayerProps) {
  const t = useTranslations('video');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [subtitlesOn, setSubtitlesOn] = useState(Boolean(subtitleUrl));
  const onSnapshotRef = useRef(onSnapshot);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onSnapshotRef.current = onSnapshot;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onSnapshot, onReady, onError]);

  /** Bật/tắt phụ đề bằng cách đổi chế độ của track */
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const track = video.textTracks[0];
    if (!track) return;
    track.mode = subtitlesOn ? 'showing' : 'hidden';
  }, [subtitlesOn, subtitleUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
  }, [rate]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.volume = volume;
  }, [muted, volume]);

  const report = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    onSnapshotRef.current({
      playing: !video.paused && !video.ended,
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      buffered: video.buffered.length > 0 ? video.buffered.end(video.buffered.length - 1) : 0,
    });
  }, []);

  /** Sẵn sàng: nối các sự kiện và đưa ra "handle" điều khiển cho khung cha */
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handle: PlayerHandle = {
      play: () => void video.play().catch(() => onErrorRef.current('autoplay-blocked')),
      pause: () => video.pause(),
      seekTo: (seconds: number) => {
        video.currentTime = Math.max(0, Math.min(video.duration || seconds, seconds));
        report();
      },
      setRate: (value: number) => {
        video.playbackRate = value;
      },
      setMuted: (value: boolean) => {
        video.muted = value;
      },
      setVolume: (value: number) => {
        video.volume = value;
      },
      requestPip:
        typeof document !== 'undefined' && document.pictureInPictureEnabled
          ? () => {
              void video.requestPictureInPicture().catch(() => onErrorRef.current('pip-failed'));
            }
          : undefined,
    };

    if (startSeconds > 1) {
      video.currentTime = startSeconds;
    }
    video.playbackRate = rate;
    video.muted = muted;
    video.volume = volume;

    const events: Array<keyof HTMLMediaElementEventMap> = ['play', 'pause', 'timeupdate', 'progress', 'loadedmetadata', 'ended', 'seeked'];
    events.forEach((event) => video.addEventListener(event, report));
    onReadyRef.current(handle);
    report();

    return () => {
      events.forEach((event) => video.removeEventListener(event, report));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, startSeconds, report]);

  if (failed) {
    return (
      <div className="grid h-full place-items-center bg-slate-900 p-6 text-center text-white">
        <div className="space-y-2">
          <TriangleAlert className="mx-auto size-8 text-amber-300" aria-hidden="true" />
          <p className="text-sm font-medium">{t('fileErrorTitle')}</p>
          <p className="text-xs text-white/70">{t('fileErrorDescription')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-black">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        className="h-full w-full"
        onError={(e) => {
          console.warn('[FilePlayer] Video error:', e);
          setFailed(true);
          onErrorRef.current('file-load-failed');
        }}
      >
        {subtitleUrl ? (
          <track kind="subtitles" src={subtitleUrl} srcLang="vi" label={t('subtitlesLabel')} default={subtitlesOn} />
        ) : null}
      </video>

      {subtitleUrl ? (
        <Button
          variant={subtitlesOn ? 'default' : 'secondary'}
          size="icon"
          className="absolute bottom-3 right-3 size-8"
          aria-label={t('toggleSubtitles')}
          aria-pressed={subtitlesOn}
          onClick={() => setSubtitlesOn((previous) => !previous)}
        >
          <Captions className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
