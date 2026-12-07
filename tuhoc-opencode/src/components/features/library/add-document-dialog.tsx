'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDropzone } from 'react-dropzone';
import {
  CheckCircle2,
  CloudUpload,
  FileVideo,
  ListVideo,
  Link2,
  Loader2,
  Sparkles,
  Trash2,
  Youtube,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { FILE_LIMITS } from '@/lib/constants';
import { formatDurationShort } from '@/lib/format';
import { parseYouTubeUrl, siteNameFromUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { documentsService, coursesService, adminService } from '@/services';
import { useAuth } from '@/hooks/use-auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ProcessingProgress } from './processing-status';
import type { DifficultyLevel, Document, YouTubePreview } from '@/types';

type AddMethod = 'file' | 'video' | 'youtube' | 'article';

const DIFFICULTIES: DifficultyLevel[] = ['easy', 'medium', 'hard'];

/** Kiểm tra tệp theo danh sách đuôi/mime và dung lượng tối đa */
function validateFile(
  file: File,
  limits: { maxSizeMb: number; extensions: readonly string[]; mimeTypes: readonly string[] },
): string | null {
  const extension = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
  const extensionOk = limits.extensions.includes(extension);
  const mimeOk = limits.mimeTypes.includes(file.type);
  if (!extensionOk && !mimeOk) return `Định dạng không hỗ trợ (chỉ nhận ${limits.extensions.join(', ')}).`;
  if (file.size > limits.maxSizeMb * 1024 * 1024) return `Tệp vượt quá ${limits.maxSizeMb}MB.`;
  return null;
}

export interface AddDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Thêm xong thì thông báo cho trang thư viện làm mới danh sách */
  onCreated?: () => void;
  /** Tab mặc định khi mở (theo tab đang xem) */
  defaultScope?: 'school' | 'personal';
}

/**
 * Hộp thoại "Thêm tài liệu" với 4 cách (mục 2 mốc 2):
 * tải tệp tài liệu, tải video + phụ đề, dán link YouTube (kèm danh sách phát),
 * và lưu bài viết web. Tài liệu tạo xong sẽ hiển thị tiến trình xử lý AI.
 */
export function AddDocumentDialog({ open, onOpenChange, onCreated }: AddDocumentDialogProps) {
  const t = useTranslations('addDocument');
  const tLibrary = useTranslations('library');
  const tTypes = useTranslations('library.types');
  const queryClient = useQueryClient();
  const { isAuthenticated, hasPermission } = useAuth();
  const canShare = hasPermission('library:share-to-community');

  const [method, setMethod] = useState<AddMethod>('file');
  const [file, setFile] = useState<File | null>(null);
  const [subtitleFile, setSubtitleFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [chapterId, setChapterId] = useState('none');
  const [tagInput, setTagInput] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [allowAiTraining, setAllowAiTraining] = useState(true);
  const [shareRequested, setShareRequested] = useState(false);

  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState<YouTubePreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [selectedVideos, setSelectedVideos] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [created, setCreated] = useState<Document[]>([]);
  const [processing, setProcessing] = useState<Record<string, Document['processing']>>({});
  const processingRef = useRef(processing);

  useEffect(() => {
    processingRef.current = processing;
  }, [processing]);

  const { data: ytStatus } = useQuery({
    queryKey: ['system', 'youtube-status'],
    queryFn: () => adminService.getYouTubeStatus(),
    enabled: open && isAuthenticated && method === 'youtube',
    retry: false,
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['courses', 'list', 'library'],
    queryFn: () => coursesService.list(),
    enabled: open && isAuthenticated,
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ['courses', 'chapters', courseId],
    queryFn: () => coursesService.getChapters(courseId),
    enabled: open && Boolean(courseId),
  });

  useEffect(() => {
    if (courseId || courses.length === 0) return;
    setCourseId(courses[0]!.id);
  }, [courses, courseId]);

  /* ------------------------- Tệp: kéo-thả & kiểm tra ------------------------- */
  const onDropDocument = useCallback(
    (accepted: File[]) => {
      const next = accepted[0];
      if (!next) return;
      const message = validateFile(next, FILE_LIMITS.document);
      if (message) {
        setError(message);
        return;
      }
      setError(null);
      setFile(next);
      if (!title) setTitle(next.name.replace(/\.[^.]+$/, ''));
    },
    [title],
  );

  const onDropVideo = useCallback(
    (accepted: File[]) => {
      const next = accepted[0];
      if (!next) return;
      const message = validateFile(next, FILE_LIMITS.video);
      if (message) {
        setError(message);
        return;
      }
      setError(null);
      setFile(next);
      if (!title) setTitle(next.name.replace(/\.[^.]+$/, ''));
    },
    [title],
  );

  const onDropSubtitle = useCallback((accepted: File[]) => {
    const next = accepted[0];
    if (!next) return;
    const message = validateFile(next, FILE_LIMITS.subtitle);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setSubtitleFile(next);
  }, []);

  const documentDropzone = useDropzone({
    onDrop: onDropDocument,
    multiple: false,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
    },
  });

  const videoDropzone = useDropzone({
    onDrop: onDropVideo,
    multiple: false,
    accept: { 'video/mp4': ['.mp4'], 'video/webm': ['.webm'], 'video/x-m4v': ['.m4v'] },
  });

  const subtitleDropzone = useDropzone({
    onDrop: onDropSubtitle,
    multiple: false,
    accept: { 'text/plain': ['.srt'], 'text/vtt': ['.vtt'], 'application/x-subrip': ['.srt'] },
  });

  /* ------------------------------ Xem trước link ----------------------------- */
  const handlePreview = async () => {
    setError(null);
    setPreviewing(true);
    try {
      if (method === 'youtube') {
        const result = await documentsService.previewYouTube(url);
        setPreview(result);
        setTitle(result.title);
        setSelectedVideos(result.isPlaylist && result.items ? result.items.map((item) => item.videoId) : []);
      } else {
        const result = await documentsService.previewLink(url);
        setPreview({
          videoId: '',
          title: result.title,
          channelTitle: result.siteName,
          thumbnailUrl: result.thumbnailUrl ?? '',
          durationSeconds: result.estimatedReadingMinutes * 60,
          publishedAt: new Date().toISOString(),
          description: result.description,
          isPlaylist: false,
        });
        setTitle(result.title);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('errors.previewFailed'));
      setPreview(null);
    } finally {
      setPreviewing(false);
    }
  };

  /* ------------------------- Tạo tài liệu & xử lý AI ------------------------- */
  const resetForm = () => {
    setFile(null);
    setSubtitleFile(null);
    setError(null);
    setTitle('');
    setDescription('');
    setTagInput('');
    setDifficulty('medium');
    setAllowAiTraining(true);
    setShareRequested(false);
    setUrl('');
    setPreview(null);
    setSelectedVideos([]);
    setUploadProgress(0);
  };

  const closeDialog = () => {
    onOpenChange(false);
    setCreated([]);
    setProcessing({});
    resetForm();
  };

  const tagNames = useMemo(
    () =>
      tagInput
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    [tagInput],
  );

  const handleSubmit = async () => {
    setError(null);
    if (!courseId) {
      setError(t('errors.courseRequired'));
      return;
    }

    setSubmitting(true);
    try {
      const createdDocuments: Document[] = [];

      if (method === 'file' || method === 'video') {
        if (!file) {
          setError(method === 'file' ? t('errors.fileRequired') : t('errors.videoRequired'));
          setSubmitting(false);
          return;
        }
        // Giả lập tiến trình tải tệp để người dùng thấy phản hồi rõ ràng
        setUploadProgress(0);
        const document = await documentsService.upload(
          {
            file,
            title: title || file.name,
            description,
            courseId,
            chapterId: chapterId === 'none' ? undefined : chapterId,
            tagNames,
            difficulty,
            allowAiTraining,
            shareRequested: canShare && shareRequested,
            subtitleFile: method === 'video' ? subtitleFile : null,
          },
          (percent) => setUploadProgress(percent),
        );
        createdDocuments.push(document);
      } else if (method === 'youtube') {
        if (!preview) {
          setError(t('errors.previewRequired'));
          setSubmitting(false);
          return;
        }
        if (preview.isPlaylist && preview.items) {
          const chosen = preview.items.filter((item) => selectedVideos.includes(item.videoId));
          if (chosen.length === 0) {
            setError(t('errors.playlistEmpty'));
            setSubmitting(false);
            return;
          }
          for (const item of chosen) {
            createdDocuments.push(
              await documentsService.addLink({
                url: `https://www.youtube.com/watch?v=${item.videoId}`,
                title: item.title,
                description,
                courseId,
                chapterId: chapterId === 'none' ? undefined : chapterId,
                tagNames,
                difficulty,
                resourceType: 'youtube',
                allowAiTraining,
                shareRequested: canShare && shareRequested,
                durationSeconds: item.durationSeconds ?? undefined,
                thumbnailUrl: item.thumbnailUrl,
              }),
            );
          }
        } else {
          createdDocuments.push(
            await documentsService.addLink({
              url,
              title: title || preview.title,
              description,
              courseId,
              chapterId: chapterId === 'none' ? undefined : chapterId,
              tagNames,
              difficulty,
              resourceType: 'youtube',
              allowAiTraining,
              shareRequested: canShare && shareRequested,
              durationSeconds: preview.durationSeconds ?? undefined,
              thumbnailUrl: preview.thumbnailUrl,
            }),
          );
        }
      } else {
        if (!preview) {
          setError(t('errors.previewRequired'));
          setSubmitting(false);
          return;
        }
        createdDocuments.push(
          await documentsService.addLink({
            url,
            title: title || preview.title,
            description,
            courseId,
            chapterId: chapterId === 'none' ? undefined : chapterId,
            tagNames,
            difficulty,
            resourceType: 'article',
            allowAiTraining,
            shareRequested: canShare && shareRequested,
          }),
        );
      }

      setCreated((previous) => [...createdDocuments, ...previous]);
      setProcessing((previous) => {
        const next = { ...previous };
        createdDocuments.forEach((document) => {
          next[document.id] = document.processing;
        });
        return next;
      });
      toast.success(t('created', { count: createdDocuments.length }));
      resetForm();
      onCreated?.();
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('errors.submitFailed'));
    } finally {
      setSubmitting(false);
      setUploadProgress(100);
    }
  };

  /* ------------ Theo dõi trạng thái xử lý AI cho tài liệu vừa tạo ------------ */
  useEffect(() => {
    if (created.length === 0) return;

    const timer = window.setInterval(() => {
      created.forEach(async (document) => {
        if (processingRef.current[document.id]?.stage === 'ready') return;
        try {
          const state = await documentsService.getProcessingState(document.id);
          setProcessing((previous) => ({ ...previous, [document.id]: state }));
          if (state.stage === 'ready') {
            toast.success(t('readyToast', { title: document.title }));
            void queryClient.invalidateQueries({ queryKey: ['documents'] });
          }
        } catch {
          /* bỏ qua lỗi tạm thời khi hỏi trạng thái */
        }
      });
    }, 1_500);

    return () => window.clearInterval(timer);
  }, [created, queryClient, t]);

  const busy = submitting || previewing;
  const allReady = created.length > 0 && created.every((document) => processing[document.id]?.stage === 'ready');

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? onOpenChange(true) : closeDialog())}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <Tabs value={method} onValueChange={(value) => { setMethod(value as AddMethod); setPreview(null); setError(null); }}>
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
            <TabsTrigger value="file" className="gap-1.5">
              <CloudUpload className="size-4" aria-hidden="true" />
              {t('methods.file')}
            </TabsTrigger>
            <TabsTrigger value="video" className="gap-1.5">
              <FileVideo className="size-4" aria-hidden="true" />
              {t('methods.video')}
            </TabsTrigger>
            <TabsTrigger value="youtube" className="gap-1.5">
              <Youtube className="size-4" aria-hidden="true" />
              {t('methods.youtube')}
            </TabsTrigger>
            <TabsTrigger value="article" className="gap-1.5">
              <Link2 className="size-4" aria-hidden="true" />
              {t('methods.article')}
            </TabsTrigger>
          </TabsList>

          {/* ------------------------------ Tải tệp ------------------------------ */}
          <TabsContent value="file" className="space-y-3">
            <div
              {...documentDropzone.getRootProps()}
              className={cn(
                'cursor-pointer rounded-xl border-2 border-dashed border-border p-6 text-center transition-colors hover:border-primary/50',
                documentDropzone.isDragActive && 'border-primary bg-primary/5',
              )}
            >
              <input {...documentDropzone.getInputProps()} />
              <CloudUpload className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">{t('dropzone.fileTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('dropzone.fileHint', { size: FILE_LIMITS.document.maxSizeMb })}</p>
            </div>
            {file ? (
              <FileRow name={file.name} size={file.size} onRemove={() => setFile(null)} removeLabel={t('remove')} />
            ) : null}
            {submitting ? <Progress value={uploadProgress} className="h-2" /> : null}
          </TabsContent>

          {/* --------------------------- Tải video --------------------------- */}
          <TabsContent value="video" className="space-y-3">
            <div
              {...videoDropzone.getRootProps()}
              className={cn(
                'cursor-pointer rounded-xl border-2 border-dashed border-border p-6 text-center transition-colors hover:border-primary/50',
                videoDropzone.isDragActive && 'border-primary bg-primary/5',
              )}
            >
              <input {...videoDropzone.getInputProps()} />
              <FileVideo className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">{t('dropzone.videoTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('dropzone.videoHint', { size: FILE_LIMITS.video.maxSizeMb })}</p>
            </div>
            {file ? <FileRow name={file.name} size={file.size} onRemove={() => setFile(null)} removeLabel={t('remove')} /> : null}

            <div
              {...subtitleDropzone.getRootProps()}
              className="cursor-pointer rounded-xl border-2 border-dashed border-border p-4 text-center transition-colors hover:border-primary/50"
            >
              <input {...subtitleDropzone.getInputProps()} />
              <p className="text-sm font-medium">{t('dropzone.subtitleTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('dropzone.subtitleHint')}</p>
            </div>
            {subtitleFile ? (
              <FileRow name={subtitleFile.name} size={subtitleFile.size} onRemove={() => setSubtitleFile(null)} removeLabel={t('remove')} />
            ) : null}
            {submitting ? <Progress value={uploadProgress} className="h-2" /> : null}
          </TabsContent>

          {/* --------------------------- Link YouTube --------------------------- */}
          <TabsContent value="youtube" className="space-y-3">
            {ytStatus && !ytStatus.apiKeyConfigured && !ytStatus.ytDlpAvailable ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200">
                Chưa cấu hình khóa YouTube Data API và máy chủ chưa có yt-dlp. Chỉ hỗ trợ xem trước video đơn lẻ (thời lượng chưa xác định). Không hỗ trợ danh sách phát.
              </div>
            ) : null}
            <div className="flex gap-2">
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder={t('youtubePlaceholder')}
                aria-label={t('youtubePlaceholder')}
              />
              <Button variant="outline" onClick={handlePreview} disabled={!url.trim() || previewing} className="gap-1.5">
                {previewing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Youtube className="size-4" aria-hidden="true" />}
                {t('preview')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t('youtubeHint')}</p>
            {preview && parseYouTubeUrl(url) ? <span className="sr-only">{preview.videoId}</span> : null}
          </TabsContent>

          {/* ---------------------------- Bài viết ---------------------------- */}
          <TabsContent value="article" className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder={t('articlePlaceholder')}
                aria-label={t('articlePlaceholder')}
              />
              <Button variant="outline" onClick={handlePreview} disabled={!url.trim() || previewing} className="gap-1.5">
                {previewing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
                {t('preview')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t('articleHint')}</p>
          </TabsContent>
        </Tabs>

        {/* ------------------------------ Xem trước ------------------------------ */}
        {preview ? (
          <>
            <Separator />
            <div className="rounded-xl border border-border p-3">
              <div className="flex gap-3">
                {preview.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview.thumbnailUrl}
                    alt=""
                    className="h-20 w-32 shrink-0 rounded-lg border border-border object-cover"
                  />
                ) : null}
                <div className="min-w-0 space-y-1">
                  <p className="line-clamp-2 text-sm font-medium">{preview.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {method === 'youtube' ? preview.channelTitle : siteNameFromUrl(url)}
                    {preview.durationSeconds && preview.durationSeconds > 0
                      ? ` · ${formatDurationShort(preview.durationSeconds)}`
                      : method === 'youtube'
                      ? ' · Chưa xác định thời lượng'
                      : ''}
                  </p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{preview.description}</p>
                </div>
              </div>

              {preview.isPlaylist && preview.items ? (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      <ListVideo className="size-4" aria-hidden="true" />
                      {t('playlistTitle', { count: preview.items.length })}
                    </p>
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setSelectedVideos(preview.items!.map((item) => item.videoId))}
                      >
                        {t('selectAll')}
                      </button>
                      <button type="button" className="text-primary hover:underline" onClick={() => setSelectedVideos([])}>
                        {t('clearAll')}
                      </button>
                    </div>
                  </div>
                  <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                    {preview.items.map((item) => (
                      <label key={item.videoId} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2 text-xs">
                        <Checkbox
                          checked={selectedVideos.includes(item.videoId)}
                          onCheckedChange={(value) =>
                            setSelectedVideos((previous) =>
                              value ? [...previous, item.videoId] : previous.filter((id) => id !== item.videoId),
                            )
                          }
                        />
                        <span className="line-clamp-1 flex-1">{item.title}</span>
                        <span className="text-muted-foreground">
                          {item.durationSeconds && item.durationSeconds > 0
                            ? formatDurationShort(item.durationSeconds)
                            : 'Chưa xác định thời lượng'}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {/* --------------------------- Thông tin chung --------------------------- */}
        <Separator />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="doc-title">{t('fields.title')}</Label>
            <Input id="doc-title" value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-course">{t('fields.course')}</Label>
            <Select value={courseId} onValueChange={(value) => { setCourseId(value); setChapterId('none'); }}>
              <SelectTrigger id="doc-course">
                <SelectValue placeholder={t('fields.coursePlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((course) => (
                  <SelectItem key={course.id} value={course.id}>
                    {course.name} · {course.shortName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-chapter">{t('fields.chapter')}</Label>
            <Select value={chapterId} onValueChange={setChapterId} disabled={chapters.length === 0}>
              <SelectTrigger id="doc-chapter">
                <SelectValue placeholder={t('fields.chapterPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('fields.noChapter')}</SelectItem>
                {chapters.map((chapter) => (
                  <SelectItem key={chapter.id} value={chapter.id}>
                    {chapter.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-tags">{t('fields.tags')}</Label>
            <Input
              id="doc-tags"
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              placeholder={t('fields.tagsPlaceholder')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-difficulty">{t('fields.difficulty')}</Label>
            <Select value={difficulty} onValueChange={(value) => setDifficulty(value as DifficultyLevel)}>
              <SelectTrigger id="doc-difficulty">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIFFICULTIES.map((level) => (
                  <SelectItem key={level} value={level}>
                    {tLibrary(`difficulty.${level}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="doc-description">{t('fields.description')}</Label>
            <Textarea
              id="doc-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              placeholder={t('fields.descriptionPlaceholder')}
            />
          </div>
        </div>

        <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-2">
            <Switch checked={allowAiTraining} onCheckedChange={setAllowAiTraining} />
            <span className="space-y-0.5">
              <span className="flex items-center gap-1 text-sm font-medium">
                <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                {t('fields.allowAi')}
              </span>
              <span className="block text-xs text-muted-foreground">{t('fields.allowAiHint')}</span>
            </span>
          </label>
          <label className={cn('flex items-start gap-2', canShare ? 'cursor-pointer' : 'opacity-60')}>
            <Switch checked={shareRequested} onCheckedChange={setShareRequested} disabled={!canShare} />
            <span className="space-y-0.5">
              <span className="flex items-center gap-1 text-sm font-medium">{t('fields.share')}</span>
              <span className="block text-xs text-muted-foreground">
                {canShare ? t('fields.shareHint') : t('fields.shareTeacherOnly')}
              </span>
            </span>
          </label>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {/* ------------------------- Tiến trình xử lý AI ------------------------- */}
        {created.length > 0 ? (
          <div className="space-y-3 rounded-xl border border-border p-3">
            <p className="text-sm font-medium">{t('processingTitle')}</p>
            {created.map((document) => {
              const state = processing[document.id];
              return (
                <div key={document.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="line-clamp-1 text-sm">{document.title}</p>
                    {state?.stage === 'ready' ? (
                      <Link
                        href={
                          document.resourceType === 'youtube' || document.resourceType === 'video'
                            ? `/video/${document.id}`
                            : `/documents/${document.id}`
                        }
                        className="shrink-0 text-xs font-medium text-primary hover:underline"
                      >
                        {t('openNow')}
                      </Link>
                    ) : null}
                  </div>
                  {state ? <ProcessingProgress processing={state} /> : null}
                </div>
              );
            })}
            {allReady ? (
              <p className="flex items-center gap-1.5 text-xs text-success">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {t('allReady')}
              </p>
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                {t('keepOpenHint')}
              </p>
            )}
          </div>
        ) : null}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={closeDialog}>
            {created.length > 0 ? t('close') : t('cancel')}
          </Button>
          {created.length === 0 ? (
            <Button onClick={handleSubmit} disabled={busy} className="gap-2">
              {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {t('submit')}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Một dòng tệp đã chọn trong hộp thoại */
function FileRow({
  name,
  size,
  onRemove,
  removeLabel,
}: {
  name: string;
  size: number;
  onRemove: () => void;
  removeLabel: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
      <Badge variant="secondary" className="font-normal">
        {name.split('.').pop()?.toUpperCase()}
      </Badge>
      <span className="line-clamp-1 flex-1">{name}</span>
      <span className="text-xs text-muted-foreground">{(size / 1024 / 1024).toFixed(1)} MB</span>
      <Button variant="ghost" size="icon" className="size-7" onClick={onRemove} aria-label={removeLabel}>
        <Trash2 className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}
