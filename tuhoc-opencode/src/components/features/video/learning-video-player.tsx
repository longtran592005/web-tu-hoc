'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Keyboard,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { DEFAULT_APP_SETTINGS, QUERY_STALE_TIME, VIDEO_PLAYER } from '@/lib/constants';
import { formatMinutes, formatTimecode } from '@/lib/format';
import { coveragePercent, isCompletionReached } from '@/lib/segments';
import { cn } from '@/lib/utils';
import { mapVideoErrorMessage } from '@/lib/video-error';
import { documentsService, studyService } from '@/services';
import { Link } from '@/i18n/navigation';
import { useStudyTracker } from '@/hooks/use-study-tracker';
import { SEEK_TO_EVENT } from '@/hooks/use-open-citation';
import { useSettingsStore } from '@/stores/settings.store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState } from '@/components/common/error-state';
import { StudyStatusBadge } from '@/components/common/study-status-badge';
import { VideoSkeleton } from '@/components/common/skeletons';
import { LectureNotesSection } from '@/components/features/lecture-notes/lecture-notes-section';
import { BookmarkDialog } from './bookmark-dialog';
import { VideoSidePanel, type VideoSidePanelTab } from './video-side-panel';
import type { PlayerHandle, PlayerSnapshot } from './youtube-player';
import type { VideoBookmark } from '@/types';

/** Trình phát tệp nạp động (chỉ dùng khi tài liệu là video tệp) */
const FilePlayer = dynamic(() => import('./file-player').then((module) => module.FilePlayer), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-black" />,
});
const YouTubePlayer = dynamic(() => import('./youtube-player').then((module) => module.YouTubePlayer), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-black" />,
});

export interface LearningVideoPlayerProps {
  documentId: string;
  /** Thời điểm bắt đầu từ `?t=` (ưu tiên hơn vị trí xem dở) */
  initialTime?: number;
}

/**
 * Trình phát video hợp nhất (mục 2.3 — phần chi tiết nhất của mốc 2).
 *
 * Cùng một giao diện điều khiển cho YouTube (IFrame API) và video tệp
 * (`<video>`): play/pause, tua, tốc độ, âm lượng, phím tắt, chế độ rạp hát,
 * Picture-in-Picture (video tệp), ghi chú/điểm ghi nhớ theo mốc thời gian, và
 * ghi nhận thời gian học thực tế kèm điều kiện "đánh dấu hoàn thành ≥ 80%".
 */
export function LearningVideoPlayer({ documentId, initialTime }: LearningVideoPlayerProps) {
  const t = useTranslations('video');
  const tLibrary = useTranslations('library');
  const queryClient = useQueryClient();
  const completionThreshold = useSettingsStore(
    (state) => state.settings.study?.completionThreshold ?? DEFAULT_APP_SETTINGS.study.completionThreshold,
  );
  const savedRate = useSettingsStore((state) => state.settings.playbackRate ?? 1);

  const handleRef = useRef<PlayerHandle | null>(null);
  const [snapshot, setSnapshot] = useState<PlayerSnapshot>({ playing: false, currentTime: 0, duration: 0, buffered: 0 });
  const [rate, setRate] = useState(savedRate);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [hasPip, setHasPip] = useState(false);
  const [theater, setTheater] = useState(false);
  const [tab, setTab] = useState<VideoSidePanelTab>('chapters');
  const [creatingNote, setCreatingNote] = useState(false);
  const [bookmarkDialog, setBookmarkDialog] = useState<{ open: boolean; bookmark?: VideoBookmark | null }>({ open: false });
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [startSeconds, setStartSeconds] = useState<number | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [playBlocked, setPlayBlocked] = useState(false);
  const [aiDraftSeed, setAiDraftSeed] = useState<string | undefined>();

  const playerQuery = useQuery({
    queryKey: ['documents', 'player', documentId],
    queryFn: () => documentsService.getPlayerData(documentId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const videoIdsQuery = useQuery({
    queryKey: ['documents', 'videos'],
    queryFn: () => documentsService.listVideos(),
    staleTime: QUERY_STALE_TIME.medium,
    enabled: bookmarkDialog.open,
  });

  const document = playerQuery.data?.document;
  const progress = playerQuery.data?.progress ?? null;

  /* ---------------------- Xác định điểm bắt đầu phát ---------------------- */
  useEffect(() => {
    if (!playerQuery.data || startSeconds !== null) return;
    const savedPosition = playerQuery.data.progress?.positionSeconds ?? 0;
    // `?t=` luôn được ưu tiên; nếu không có thì phát tiếp vị trí xem dở
    const resolved =
      initialTime !== undefined && initialTime > 0
        ? Math.floor(initialTime)
        : savedPosition >= VIDEO_PLAYER.minResumeSeconds
          ? Math.floor(savedPosition)
          : 0;
    setStartSeconds(resolved);
    setCompleted(Boolean(playerQuery.data.progress?.completed));
  }, [playerQuery.data, initialTime, startSeconds]);

  /**
   * Trục thời gian của video = thời lượng **do tài liệu khai báo** (giảng viên/backend
   * lấy khi thêm video). Chương, phụ đề, điểm ghi nhớ và % bao phủ đều tính theo
   * trục này nên chỉ số luôn khớp nhau; chỉ khi tài liệu chưa khai báo thời lượng
   * (ví dụ vừa dán link) mới lấy thời lượng đọc trực tiếp từ trình phát.
   */
  const durationSeconds = document?.durationSeconds || snapshot.duration || 0;

  const tracker = useStudyTracker({
    resourceId: documentId,
    resourceTitle: document?.title ?? '',
    resourceType: 'video',
    courseId: document?.courseId,
    enabled: Boolean(document && startSeconds !== null),
    playing: snapshot.playing,
    currentTime: snapshot.currentTime,
    durationSeconds: durationSeconds > 0 ? durationSeconds : undefined,
  });

  /* --------------------------- Điều khiển tiện ích --------------------------- */
  const handleDirectPlay = useCallback(() => {
    setPlayBlocked(false);
    handleRef.current?.play();
  }, []);

  const togglePlay = useCallback(() => {
    if (snapshot.playing) handleRef.current?.pause();
    else handleDirectPlay();
  }, [snapshot.playing, handleDirectPlay]);

  const seekTo = useCallback((seconds: number) => {
    const target = Math.max(0, durationSeconds > 0 ? Math.min(seconds, durationSeconds) : seconds);
    handleRef.current?.seekTo(target);
    setSnapshot((previous) => ({ ...previous, currentTime: target }));
  }, [durationSeconds]);

  const skip = useCallback(
    (delta: number) => {
      seekTo(snapshot.currentTime + delta);
    },
    [seekTo, snapshot.currentTime],
  );

  // Trích dẫn video trong AI cố vấn phát sự kiện tua tới đúng giây (mốc 3, mục 4).
  useEffect(() => {
    const handleSeekRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ documentId?: string; seconds: number }>).detail;
      if (!detail || detail.documentId !== documentId) return;
      seekTo(detail.seconds);
    };
    window.addEventListener(SEEK_TO_EVENT, handleSeekRequest);
    return () => window.removeEventListener(SEEK_TO_EVENT, handleSeekRequest);
  }, [documentId, seekTo]);

  const toggleMute = useCallback(() => {
    setMuted((previous) => {
      handleRef.current?.setMuted(!previous);
      return !previous;
    });
  }, []);

  const changeRate = useCallback((value: number) => {
    setRate(value);
    handleRef.current?.setRate(value);
  }, []);

  /* ------------------------------- Phím tắt ------------------------------- */
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable === true;
      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;

      switch (event.key.toLowerCase()) {
        case ' ':
        case 'k':
          event.preventDefault();
          togglePlay();
          break;
        case 'arrowleft':
          event.preventDefault();
          skip(-VIDEO_PLAYER.skipSeconds);
          break;
        case 'arrowright':
          event.preventDefault();
          skip(VIDEO_PLAYER.skipSeconds);
          break;
        case 'j':
          event.preventDefault();
          skip(-VIDEO_PLAYER.jumpSeconds);
          break;
        case 'l':
          event.preventDefault();
          skip(VIDEO_PLAYER.jumpSeconds);
          break;
        case 'm':
          event.preventDefault();
          toggleMute();
          break;
        case 'n':
          event.preventDefault();
          setTab('notes');
          setCreatingNote(true);
          break;
        case 'b':
          event.preventDefault();
          setBookmarkDialog({ open: true, bookmark: null });
          break;
        case 't':
          event.preventDefault();
          setTheater((previous) => !previous);
          break;
        case 'p':
          event.preventDefault();
          if (hasPip) handleRef.current?.requestPip?.();
          break;
        case 'escape':
          if (theater) setTheater(false);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, skip, toggleMute, theater, hasPip]);

  /* ---------------------------- Ghi tiến độ xem ---------------------------- */
  const saveProgress = useCallback(() => {
    if (!document || durationSeconds <= 0) return;
    void studyService
      .saveVideoProgress({
        videoId: documentId,
        positionSeconds: Math.floor(snapshot.currentTime),
        watchedSeconds: Math.floor(tracker.effectiveSeconds),
        segments: tracker.segments,
        coveragePercent: Math.round(tracker.coverage),
      })
      .catch(() => undefined);
  }, [document, documentId, durationSeconds, snapshot.currentTime, tracker.effectiveSeconds, tracker.segments, tracker.coverage]);

  const saveProgressRef = useRef(saveProgress);
  useEffect(() => {
    saveProgressRef.current = saveProgress;
  }, [saveProgress]);

  useEffect(() => {
    const timer = window.setInterval(() => saveProgressRef.current(), VIDEO_PLAYER.progressSaveIntervalMs);
    return () => {
      window.clearInterval(timer);
      saveProgressRef.current();
    };
  }, []);

  /* ------------------------------- Mutations ------------------------------- */
  const completeMutation = useMutation({
    mutationFn: () => studyService.markCompleted(documentId, 'video'),
    onSuccess: () => {
      setCompleted(true);
      setConfirmComplete(false);
      toast.success(t('completedToast'));
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['study'] });
    },
    onError: () => toast.error(t('completedFailed')),
  });

  const favoriteMutation = useMutation({
    mutationFn: () => documentsService.toggleFavorite(documentId),
    onSuccess: (result) => {
      toast.success(result.isFavorite ? tLibrary('toasts.favorited') : tLibrary('toasts.unfavorited'));
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
  });

  const createNoteMutation = useMutation({
    mutationFn: (payload: { timeSeconds: number; content: string }) => documentsService.createVideoNote(documentId, payload),
    onSuccess: () => {
      setCreatingNote(false);
      toast.success(t('noteCreated'));
      void queryClient.invalidateQueries({ queryKey: ['documents', 'player', documentId] });
    },
    onError: () => toast.error(t('noteFailed')),
  });

  const updateNoteMutation = useMutation({
    mutationFn: ({ noteId, content }: { noteId: string; content: string }) =>
      documentsService.updateVideoNote(noteId, { content }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['documents', 'player', documentId] }),
    onError: () => toast.error(t('noteFailed')),
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (noteId: string) => documentsService.removeVideoNote(noteId),
    onSuccess: () => {
      toast.success(t('noteDeleted'));
      void queryClient.invalidateQueries({ queryKey: ['documents', 'player', documentId] });
    },
    onError: () => toast.error(t('noteFailed')),
  });

  /* ------------------------------- Render ------------------------------- */
  if (playerQuery.isError) {
    return <ErrorState error={playerQuery.error} onRetry={() => void playerQuery.refetch()} />;
  }

  if (playerQuery.isPending || !document) {
    return <VideoSkeleton />;
  }

  const chapters = playerQuery.data?.chapters ?? [];
  const transcript = playerQuery.data?.transcript ?? [];
  const notes = playerQuery.data?.notes ?? [];
  const bookmarks = playerQuery.data?.bookmarks ?? [];
  const insights = playerQuery.data?.insights ?? [];
  const coverage = Math.round(tracker.coverage);
  const canComplete =
    completed || isCompletionReached(coveragePercent(tracker.segments, durationSeconds), completionThreshold);
  const isYouTube = Boolean(document.youtubeId);
  const isFileVideo = !isYouTube && (document.videoSource === 'file' || Boolean(document.fileUrl));

  const bookmarkChips =
    durationSeconds > 0
      ? bookmarks.map((bookmark) => {
          const bTime = bookmark.timeSeconds ?? (bookmark as unknown as { positionSeconds?: number }).positionSeconds ?? 0;
          return { ...bookmark, percent: (bTime / durationSeconds) * 100 };
        })
      : [];
  const watchedRanges =
    durationSeconds > 0 ? tracker.segments.map((segment) => ({ start: (segment.start / durationSeconds) * 100, end: (segment.end / durationSeconds) * 100 })) : [];
  const chapterMarks = durationSeconds > 0 ? chapters.map((chapter) => (chapter.startSeconds / durationSeconds) * 100) : [];

  const playerArea = (
    <div className={cn('relative aspect-video w-full overflow-hidden rounded-xl bg-black', theater && 'max-h-[75vh]')}>
      {isFileVideo ? (
        <FilePlayer
          src={document.fileUrl ?? ''}
          subtitleUrl={document.subtitleUrl}
          poster={document.thumbnailUrl}
          startSeconds={startSeconds ?? 0}
          rate={rate}
          muted={muted}
          volume={volume}
          onReady={(handle) => {
            handleRef.current = handle;
            setHasPip(typeof handle.requestPip === 'function');
          }}
          onSnapshot={setSnapshot}
          onError={(message) => {
            const friendly = mapVideoErrorMessage(message, t);
            if (friendly) toast.error(friendly);
            else setPlayBlocked(true);
          }}
        />
      ) : (
        <YouTubePlayer
          videoId={document.youtubeId ?? ''}
          startSeconds={startSeconds ?? 0}
          rate={rate}
          muted={muted}
          volume={volume}
          onReady={(handle) => {
            handleRef.current = handle;
            setHasPip(false);
          }}
          onSnapshot={(snap) => {
            setSnapshot(snap);
            if (snap.playing) setPlayBlocked(false);
          }}
          onError={(message) => {
            const friendly = mapVideoErrorMessage(message, t);
            if (friendly) toast.error(friendly);
            else setPlayBlocked(true);
          }}
          onPlayBlocked={() => setPlayBlocked(true)}
        />
      )}

      {/* Lớp phủ nút lớn "Tiếp tục từ mm:ss" / "Phát" / "Bấm để phát" khi video đang dừng */}
      {!snapshot.playing && (
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-14 z-20 flex items-center justify-center bg-black/35 backdrop-blur-[1px] transition-all">
          <button
            type="button"
            data-testid="video-prominent-play-button"
            onClick={(e) => {
              e.stopPropagation();
              handleDirectPlay();
            }}
            className="pointer-events-auto group flex items-center gap-3 rounded-full bg-primary/95 px-6 py-3.5 text-base font-semibold text-primary-foreground shadow-2xl ring-4 ring-primary/30 transition hover:scale-105 hover:bg-primary active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary"
            aria-label={
              playBlocked
                ? t('clickToPlay')
                : startSeconds && startSeconds > 0
                  ? t('resumeAt', { time: formatTimecode(startSeconds) })
                  : t('playVideoPrompt')
            }
          >
            <Play className="size-6 fill-current transition-transform group-hover:scale-110" aria-hidden="true" />
            <span>
              {playBlocked
                ? t('clickToPlay')
                : startSeconds && startSeconds > 0
                  ? t('resumeAt', { time: formatTimecode(startSeconds) })
                  : t('playVideoPrompt')}
            </span>
          </button>
        </div>
      )}

      {/* Lớp bấm để phát/tạm dừng (che khung video, trừ thanh điều khiển) */}
      <button
        type="button"
        onClick={togglePlay}
        className="absolute inset-x-0 top-0 bottom-14 cursor-pointer bg-transparent"
        aria-label={snapshot.playing ? t('pause') : t('play')}
        tabIndex={-1}
      />

      {/* ------------------------------ Điều khiển ------------------------------ */}
      <div className="absolute inset-x-0 bottom-0 space-y-1 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-6">
        {/* Thanh tiến trình có chip điểm ghi nhớ + đoạn đã xem */}
        <div className={cn('relative', bookmarkChips.length > 0 ? 'h-12' : 'h-6')}>
          <div
            role="slider"
            aria-label={t('seek')}
            aria-valuemin={0}
            aria-valuemax={Math.floor(durationSeconds)}
            aria-valuenow={Math.floor(snapshot.currentTime)}
            aria-valuetext={`${formatTimecode(snapshot.currentTime)} / ${formatTimecode(durationSeconds)}`}
            tabIndex={0}
            className="group absolute inset-x-0 bottom-0 h-6 cursor-pointer"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const ratio = (event.clientX - rect.left) / rect.width;
              seekTo(ratio * durationSeconds);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') skip(VIDEO_PLAYER.skipSeconds);
              if (event.key === 'ArrowLeft') skip(-VIDEO_PLAYER.skipSeconds);
            }}
          >
          <div className="absolute top-[9px] h-1.5 w-full rounded-full bg-white/25" />
          {watchedRanges.map((range, index) => (
            <div
              key={`watched-${index}`}
              className="absolute top-[9px] h-1.5 bg-primary/80"
              style={{ left: `${range.start}%`, width: `${Math.max(0.4, range.end - range.start)}%` }}
            />
          ))}
          {chapterMarks.map((mark, index) => (
            <div key={`chapter-${index}`} className="absolute top-1 h-4 w-px bg-white/50" style={{ left: `${mark}%` }} />
          ))}
            <div
              className="absolute top-[7px] h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-primary shadow"
              style={{ left: `${durationSeconds > 0 ? (snapshot.currentTime / durationSeconds) * 100 : 0}%` }}
            />
          </div>

          {/* Chip ghi nhớ nằm ngoài role="slider" để không lồng điều khiển tương tác. */}
          {bookmarkChips.map((chip) => (
            <Tooltip key={chip.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t('bookmarks.chipLabel', { label: chip.label, time: formatTimecode(chip.timeSeconds) })}
                  className="absolute top-0 grid size-6 -translate-x-1/2 place-items-center rounded-full"
                  style={{ left: `${chip.percent}%` }}
                  onClick={() => seekTo(chip.timeSeconds)}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-3 h-6 w-px -translate-x-1/2 bg-white/40"
                  />
                  <span
                    aria-hidden="true"
                    className="relative size-3 rounded-full border border-white bg-amber-400"
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {formatTimecode(chip.timeSeconds)} · {chip.label}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-white">
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-white hover:bg-white/15 hover:text-white"
            aria-label={snapshot.playing ? t('pause') : t('play')}
            onClick={togglePlay}
          >
            {snapshot.playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-white hover:bg-white/15 hover:text-white"
            aria-label={t('back5')}
            onClick={() => skip(-VIDEO_PLAYER.skipSeconds)}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-white hover:bg-white/15 hover:text-white"
            aria-label={t('forward10')}
            onClick={() => skip(VIDEO_PLAYER.jumpSeconds)}
          >
            <RotateCw className="size-4" aria-hidden="true" />
          </Button>

          <span className="text-xs tabular-nums">
            {formatTimecode(snapshot.currentTime)} / {formatTimecode(durationSeconds)}
          </span>

          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-white hover:bg-white/15 hover:text-white"
            aria-label={muted ? t('unmute') : t('mute')}
            aria-pressed={muted}
            onClick={toggleMute}
          >
            {muted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
          </Button>

          <Select value={String(rate)} onValueChange={(value) => changeRate(Number(value))}>
            <SelectTrigger className="h-8 w-[74px] border-white/30 bg-white/10 text-xs text-white" aria-label={t('playbackRate')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VIDEO_PLAYER.playbackRates.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value}x
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="ml-auto flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-white hover:bg-white/15 hover:text-white"
                  aria-label={t('bookmark')}
                  onClick={() => setBookmarkDialog({ open: true, bookmark: null })}
                >
                  <Bookmark className="size-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('bookmarkHint')}</TooltipContent>
            </Tooltip>

            <Button
              variant="ghost"
              size="icon"
              className="size-8 text-white hover:bg-white/15 hover:text-white disabled:opacity-40"
              aria-label={t('pip')}
              disabled={!hasPip}
              onClick={() => handleRef.current?.requestPip?.()}
            >
              <PictureInPicture2 className="size-4" aria-hidden="true" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="size-8 text-white hover:bg-white/15 hover:text-white"
              aria-label={theater ? t('exitTheater') : t('theater')}
              aria-pressed={theater}
              onClick={() => setTheater((previous) => !previous)}
            >
              {theater ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className={cn('space-y-4', theater && 'fixed inset-0 z-50 overflow-y-auto bg-background p-4')}>
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 gap-1.5 text-muted-foreground">
          <Link href="/library">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {tLibrary('title')}
          </Link>
        </Button>

        <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{document.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                {document.courseName} · {document.courseShortName}
              </span>
              {document.chapterTitle ? <span>· {document.chapterTitle}</span> : null}
              <Badge variant="outline" className="font-normal">
                {document.videoSource === 'youtube' ? 'YouTube' : tLibrary('types.video')}
              </Badge>
              {startSeconds && startSeconds > 0 ? (
                <Badge variant="secondary" className="font-normal">
                  {t('resumeFrom', { time: formatTimecode(startSeconds) })}
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Sheet open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Keyboard className="size-4" aria-hidden="true" />
                  {t('shortcuts')}
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-full sm:max-w-sm">
                <SheetHeader>
                  <SheetTitle>{t('shortcutsTitle')}</SheetTitle>
                </SheetHeader>
                <ul className="mt-4 space-y-2 text-sm">
                  {SHORTCUT_KEYS.map((item) => (
                    <li key={item.keys} className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">{t(`shortcutList.${item.label}`)}</span>
                      <kbd className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs">{item.keys}</kbd>
                    </li>
                  ))}
                </ul>
              </SheetContent>
            </Sheet>

            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              aria-pressed={document.isFavorite}
              onClick={() => favoriteMutation.mutate()}
            >
              {document.isFavorite ? (
                <BookmarkCheck className="size-4 text-primary" aria-hidden="true" />
              ) : (
                <Bookmark className="size-4" aria-hidden="true" />
              )}
              {document.isFavorite ? tLibrary('actions.unfavorite') : tLibrary('actions.favorite')}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3">
          {playerArea}

          {/* -------------------- Thời gian học thực tế + hoàn thành -------------------- */}
          <Card>
            <CardContent className="space-y-3 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StudyStatusBadge reason={tracker.pauseReason} />
                  <span className="text-xs text-muted-foreground">{t('effectiveTime', { time: formatTimecode(tracker.effectiveSeconds) })}</span>
                  <span className="text-xs text-muted-foreground">{t('todayTime', { time: formatMinutes(tracker.todayMinutes) })}</span>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button
                        size="sm"
                        variant={completed ? 'secondary' : 'default'}
                        className="gap-1.5"
                        disabled={!canComplete || completed || completeMutation.isPending}
                        onClick={() => setConfirmComplete(true)}
                      >
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        {completed ? t('completed') : t('markCompleted')}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {completed
                      ? t('completedHint')
                      : canComplete
                        ? t('readyHint')
                        : t('notReadyHint', { percent: completionThreshold, current: coverage })}
                  </TooltipContent>
                </Tooltip>
              </div>
              <div className="space-y-1">
                <Progress value={coverage} className="h-1.5" />
                <p className="text-[11px] text-muted-foreground">
                  {t('coverage', { percent: coverage, threshold: completionThreshold })}
                </p>
              </div>
            </CardContent>
          </Card>

          {theater ? null : (
            <>
              <Separator />
              <LectureNotesSection
                documentId={documentId}
                mode="video"
                currentTime={snapshot.currentTime}
                onSeek={seekTo}
              />
            </>
          )}
        </div>

        <div className="h-[520px] rounded-xl border border-border bg-card p-3 lg:h-auto">
          <VideoSidePanel
            chapters={chapters}
            transcript={transcript}
            notes={notes}
            bookmarks={bookmarks}
            insights={insights}
            currentTime={snapshot.currentTime}
            activeTab={tab}
            onTabChange={(value) => {
              setTab(value);
              if (value !== 'notes') setCreatingNote(false);
            }}
            onSeek={seekTo}
            onCreateNote={(payload) => createNoteMutation.mutate(payload)}
            onUpdateNote={(noteId, content) => updateNoteMutation.mutate({ noteId, content })}
            onDeleteNote={(noteId) => deleteNoteMutation.mutate(noteId)}
            onRequestBookmark={(timeSeconds) => setBookmarkDialog({ open: true, bookmark: null })}
            onEditBookmark={(bookmark) => setBookmarkDialog({ open: true, bookmark })}
            creatingNote={creatingNote}
            videoId={documentId}
            videoTitle={document?.title}
            courseId={document?.courseId}
            aiDraftSeed={aiDraftSeed}
          />
        </div>
      </div>

      <BookmarkDialog
        open={bookmarkDialog.open}
        onOpenChange={(open) => setBookmarkDialog((previous) => ({ ...previous, open }))}
        bookmark={bookmarkDialog.bookmark ?? null}
        videoId={documentId}
        durationSeconds={durationSeconds}
        currentTime={snapshot.currentTime}
        videoOptions={videoIdsQuery.data}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['documents', 'player', documentId] });
          void queryClient.invalidateQueries({ queryKey: ['study', 'bookmarks'] });
        }}
        onDeleted={() => {
          void queryClient.invalidateQueries({ queryKey: ['documents', 'player', documentId] });
          void queryClient.invalidateQueries({ queryKey: ['study', 'bookmarks'] });
        }}
      />

      <ConfirmDialog
        open={confirmComplete}
        onOpenChange={setConfirmComplete}
        title={t('confirmCompleteTitle')}
        description={t('confirmCompleteDescription', { percent: coverage })}
        confirmLabel={t('markCompleted')}
        cancelLabel={t('cancel')}
        loading={completeMutation.isPending}
        onConfirm={() => completeMutation.mutate()}
      />
    </div>
  );
}

/** Danh sách phím tắt hiển thị trong ngăn trợ giúp */
const SHORTCUT_KEYS: Array<{ keys: string; label: string }> = [
  { keys: 'Space / K', label: 'playPause' },
  { keys: '← / →', label: 'seek5' },
  { keys: 'J / L', label: 'jump10' },
  { keys: 'N', label: 'addNote' },
  { keys: 'M', label: 'mute' },
  { keys: 'B', label: 'bookmark' },
  { keys: 'T', label: 'theater' },
  { keys: 'P', label: 'pip' },
  { keys: 'Esc', label: 'exitTheater' },
];
