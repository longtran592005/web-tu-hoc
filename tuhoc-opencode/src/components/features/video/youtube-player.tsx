'use client';

import { useEffect, useRef, useState } from 'react';
import { Play, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { loadYouTubeApi, type YouTubePlayerLike } from '@/lib/youtube';

export interface PlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setRate: (rate: number) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  /** Chỉ có với video tệp (Picture-in-Picture của thẻ <video>) */
  requestPip?: () => void;
}

export interface PlayerSnapshot {
  playing: boolean;
  currentTime: number;
  duration: number;
  buffered: number;
}

export interface YouTubePlayerProps {
  videoId: string;
  /** Thời điểm bắt đầu (giây) — dùng cho `?t=` hoặc vị trí xem dở */
  startSeconds: number;
  rate: number;
  muted: boolean;
  volume: number;
  onReady: (handle: PlayerHandle) => void;
  onSnapshot: (snapshot: PlayerSnapshot) => void;
  onError: (message: string) => void;
  onPlayBlocked?: () => void;
}

/**
 * Trình phát YouTube dựa trên IFrame Player API.
 *
 * Nạp video ở trạng thái dừng với `autoplay: 0`, cấp quyền qua allow attribute
 * và chỉ phát khi có thao tác người dùng. Nếu play bị chặn, thông báo qua callback
 * `onPlayBlocked` để hiển thị lớp phủ "Bấm để phát".
 */
export function YouTubePlayer({
  videoId,
  startSeconds,
  rate,
  muted,
  volume,
  onReady,
  onSnapshot,
  onError,
  onPlayBlocked,
}: YouTubePlayerProps) {
  const t = useTranslations('video');
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayerLike | null>(null);
  const simulatedTimeRef = useRef(startSeconds);
  const [activated, setActivated] = useState(false);
  const [mode, setMode] = useState<'loading' | 'ready' | 'simulated'>('loading');
  const [errorState, setErrorState] = useState<{ code: number; message: string } | null>(null);
  const shouldAutoPlayOnReadyRef = useRef(false);

  const onSnapshotRef = useRef(onSnapshot);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const onPlayBlockedRef = useRef(onPlayBlocked);
  const stateRef = useRef({ rate, muted, volume, playing: false, duration: 0 });

  useEffect(() => {
    onSnapshotRef.current = onSnapshot;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
    onPlayBlockedRef.current = onPlayBlocked;
  }, [onSnapshot, onReady, onError, onPlayBlocked]);

  useEffect(() => {
    stateRef.current.rate = rate;
    playerRef.current?.setPlaybackRate(rate);
  }, [rate]);

  useEffect(() => {
    stateRef.current.muted = muted;
    if (!playerRef.current) return;
    if (muted) playerRef.current.mute();
    else playerRef.current.unMute();
  }, [muted]);

  useEffect(() => {
    stateRef.current.volume = volume;
    playerRef.current?.setVolume(Math.round(volume * 100));
  }, [volume]);

  /* ------------------------- Nạp IFrame API thật ------------------------- */
  useEffect(() => {
    if (!activated) return;
    let disposed = false;
    let interval: number | null = null;

    /**
     * Đọc trạng thái trình phát mỗi 250ms khi đã sẵn sàng.
     */
    const poll = () => {
      const active = playerRef.current;
      if (disposed || !active || typeof active.getCurrentTime !== 'function') return;
      try {
        const current = active.getCurrentTime();
        const duration = active.getDuration();
        stateRef.current.duration = duration;
        onSnapshotRef.current({
          playing: stateRef.current.playing,
          currentTime: current,
          duration,
          buffered: (active.getVideoLoadedFraction?.() ?? 0) * duration,
        });
      } catch {
        /* Trình phát chưa sẵn sàng — bỏ qua nhịp này */
      }
    };

    void (async () => {
      try {
        const api = await loadYouTubeApi(8_000);
        if (disposed || !containerRef.current) return;

        const player = new api.Player(containerRef.current, {
          videoId,
          playerVars: {
            start: Math.max(0, Math.floor(startSeconds)),
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: typeof window !== 'undefined' ? window.location.origin : undefined,
          },
          events: {
            onReady: () => {
              if (disposed) return;
              playerRef.current = player;
              setMode('ready');

              // Đảm bảo iframe có đủ quyền theo Permissions-Policy
              try {
                const iframe =
                  (player as unknown as { getIframe?: () => HTMLIFrameElement }).getIframe?.() ??
                  containerRef.current?.querySelector('iframe');
                if (iframe) {
                  iframe.setAttribute(
                    'allow',
                    'autoplay; encrypted-media; picture-in-picture; fullscreen',
                  );
                  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                }
              } catch {
                /* bỏ qua nếu getIframe không khả dụng */
              }

              player.setVolume(Math.round(volume * 100));
              if (muted) player.mute();
              player.setPlaybackRate(rate);
              stateRef.current.duration = player.getDuration();

              onReadyRef.current({
                play: () => {
                  try {
                    const res: unknown = player.playVideo?.();
                    if (res && typeof (res as Promise<unknown>).catch === 'function') {
                      (res as Promise<unknown>).catch((err: unknown) => {
                        console.warn('[YouTubePlayer] playVideo rejected:', err);
                        onPlayBlockedRef.current?.();
                      });
                    }
                  } catch (err) {
                    console.warn('[YouTubePlayer] playVideo threw:', err);
                    onPlayBlockedRef.current?.();
                  }
                },
                pause: () => player.pauseVideo?.(),
                seekTo: (seconds: number) => player.seekTo?.(Math.max(0, seconds), true),
                setRate: (value: number) => player.setPlaybackRate?.(value),
                setMuted: (value: boolean) => (value ? player.mute?.() : player.unMute?.()),
                setVolume: (value: number) => player.setVolume?.(Math.round(value * 100)),
              });

              onSnapshotRef.current({
                playing: false,
                currentTime: player.getCurrentTime?.() ?? startSeconds,
                duration: player.getDuration?.() ?? 0,
                buffered: 0,
              });

              // Nếu người dùng đã bấm nút phát trước đó (từ facade), thử phát
              if (shouldAutoPlayOnReadyRef.current) {
                shouldAutoPlayOnReadyRef.current = false;
                try {
                  const res: unknown = player.playVideo?.();
                  if (res && typeof (res as Promise<unknown>).catch === 'function') {
                    (res as Promise<unknown>).catch((err: unknown) => {
                      console.warn('[YouTubePlayer] initial playVideo blocked:', err);
                      onPlayBlockedRef.current?.();
                    });
                  }
                } catch {
                  onPlayBlockedRef.current?.();
                }
              }

              if (interval === null) interval = window.setInterval(poll, 250);
            },
            onStateChange: (event: { data: number }) => {
              if (disposed) return;
              const isPlaying = event.data === api.PlayerState.PLAYING;
              stateRef.current.playing = isPlaying;
              if (event.data === api.PlayerState.ENDED) {
                stateRef.current.playing = false;
              }
              onSnapshotRef.current({
                playing: isPlaying,
                currentTime: playerRef.current?.getCurrentTime?.() ?? 0,
                duration: stateRef.current.duration || (playerRef.current?.getDuration?.() ?? 0),
                buffered:
                  (playerRef.current?.getVideoLoadedFraction?.() ?? 0) * (stateRef.current.duration || 1),
              });
            },
            onError: (event: { data: number }) => {
              if (disposed) return;
              const code = event?.data ?? -1;
              let msg = 'youtube-playback';
              if (code === 2) msg = 'youtube-invalid-param';
              else if (code === 5) msg = 'youtube-html5-error';
              else if (code === 100) msg = 'youtube-video-not-found';
              else if (code === 101 || code === 150) msg = 'youtube-not-embeddable';
              else if (code === 153) msg = 'youtube-origin-error';

              console.warn('[YouTubePlayer] onError code:', code, 'mapped:', msg);
              setErrorState({ code, message: msg });
              onErrorRef.current(msg);
            },
          },
        });
      } catch (err) {
        if (disposed) return;
        console.warn('[YouTubePlayer] API load failed, switching to simulated mode:', err);
        setMode('simulated');
      }
    })();

    return () => {
      disposed = true;
      if (interval) window.clearInterval(interval);
      try {
        playerRef.current?.destroy();
      } catch {
        /* trình phát đã bị huỷ */
      }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, activated]);

  /* --------------------- Chế độ minh hoạ (khi API lỗi) --------------------- */
  useEffect(() => {
    if (mode !== 'simulated') return;
    const duration = 3_600;
    stateRef.current.duration = duration;

    onReadyRef.current({
      play: () => {
        stateRef.current.playing = true;
      },
      pause: () => {
        stateRef.current.playing = false;
      },
      seekTo: (seconds: number) => {
        simulatedTimeRef.current = Math.max(0, Math.min(duration, seconds));
        onSnapshotRef.current({
          playing: stateRef.current.playing,
          currentTime: simulatedTimeRef.current,
          duration,
          buffered: simulatedTimeRef.current,
        });
      },
      setRate: (value: number) => {
        stateRef.current.rate = value;
      },
      setMuted: (value: boolean) => {
        stateRef.current.muted = value;
      },
      setVolume: (value: number) => {
        stateRef.current.volume = value;
      },
    });

    const timer = window.setInterval(() => {
      if (stateRef.current.playing) {
        simulatedTimeRef.current = Math.min(duration, simulatedTimeRef.current + 1 * stateRef.current.rate);
      }
      onSnapshotRef.current({
        playing: stateRef.current.playing,
        currentTime: simulatedTimeRef.current,
        duration,
        buffered: duration,
      });
    }, 1_000);

    return () => window.clearInterval(timer);
  }, [mode]);

  return (
    <div className="relative h-full w-full bg-black">
      <div ref={containerRef} className="h-full w-full" />

      {!activated ? (
        <button
          type="button"
          data-testid="youtube-facade"
          className="absolute inset-0 z-10 grid place-items-center bg-cover bg-center"
          style={{ backgroundImage: `url(https://i.ytimg.com/vi/${videoId}/hqdefault.jpg)` }}
          aria-label={t('play')}
          onClick={() => {
            shouldAutoPlayOnReadyRef.current = true;
            setMode('loading');
            setActivated(true);
          }}
        >
          <span className="absolute inset-0 bg-black/35" aria-hidden="true" />
          <span className="relative grid size-16 place-items-center rounded-full bg-black/70 text-white shadow-lg ring-2 ring-white/70">
            <Play className="ms-1 size-8" aria-hidden="true" />
          </span>
        </button>
      ) : null}

      {activated && mode === 'loading' ? (
        <div className="absolute inset-0 grid place-items-center bg-black/80">
          <p className="flex items-center gap-2 text-sm text-white/80">
            <Play className="size-4" aria-hidden="true" />
            {t('loadingPlayer')}
          </p>
        </div>
      ) : null}

      {mode === 'simulated' ? (
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-slate-900 to-slate-700 text-center text-white">
          <div className="space-y-2 px-6">
            <TriangleAlert className="mx-auto size-8 text-amber-300" aria-hidden="true" />
            <p className="text-sm font-medium">{t('simulatedTitle')}</p>
            <p className="max-w-sm text-xs text-white/70">{t('simulatedDescription')}</p>
          </div>
        </div>
      ) : null}

      {errorState && (errorState.code === 101 || errorState.code === 150) ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/90 p-6 text-center text-white">
          <div className="space-y-3">
            <TriangleAlert className="mx-auto size-10 text-amber-400" aria-hidden="true" />
            <p className="text-base font-semibold">{t('errorNotEmbeddable')}</p>
            <p className="max-w-md text-xs text-white/70">{t('errorNotEmbeddable')}</p>
            <a
              href={`https://www.youtube.com/watch?v=${videoId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 transition"
            >
              {t('watchOnYouTube')}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
