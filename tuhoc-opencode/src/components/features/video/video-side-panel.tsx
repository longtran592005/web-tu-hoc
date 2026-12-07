'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Bookmark,
  ChevronRight,
  Clock,
  Languages,
  ListTree,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatRelative, formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/common/empty-state';
import { MarkdownContent } from '@/components/common/markdown-content';
import type { TranscriptLike } from '@/services';

/** Tab AI trong panel bên chỉ tải khung chat khi thực sự mở. */
const AdvisorChat = dynamic(
  () => import('@/components/features/advisor/advisor-chat').then((module) => module.AdvisorChat),
  { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-xl bg-muted" /> },
);
import type { AiChatMode, AiScopeConfig, ID, VideoAiInsight, VideoBookmark, VideoChapter, VideoTimestampNote } from '@/types';

export type VideoSidePanelTab = 'chapters' | 'transcript' | 'notes' | 'ai';

export interface VideoSidePanelProps {
  chapters: VideoChapter[];
  transcript: TranscriptLike[];
  notes: VideoTimestampNote[];
  bookmarks: VideoBookmark[];
  insights: VideoAiInsight[];
  currentTime: number;
  activeTab: VideoSidePanelTab;
  onTabChange: (tab: VideoSidePanelTab) => void;
  onSeek: (seconds: number) => void;
  onCreateNote: (payload: { timeSeconds: number; content: string }) => void;
  onUpdateNote: (noteId: string, content: string) => void;
  onDeleteNote: (noteId: string) => void;
  onRequestBookmark: (timeSeconds: number) => void;
  onEditBookmark: (bookmark: VideoBookmark) => void;
  /** Bấm vào mốc thời gian trong ghi chú/điểm ghi nhớ */
  creatingNote: boolean;
  /** Ngữ cảnh video cho AI cố vấn (mốc 3, mục 8) */
  videoId?: ID;
  videoTitle?: string;
  courseId?: ID;
  /** Câu hỏi điền sẵn khi bấm "Hỏi AI về đoạn này" ở transcript */
  aiDraftSeed?: string;
}

/**
 * Bảng bên phải của trình phát video: Chương | Transcript | Ghi chú theo thời điểm | Hỏi AI.
 *
 * - Transcript: bấm để tua, dòng đang phát được làm nổi bật và tự cuộn tới.
 * - Ghi chú/điểm ghi nhớ: luôn hiện mốc thời gian bấm được (mục 2.3 và Bổ sung C).
 */
export function VideoSidePanel({
  chapters,
  transcript,
  notes,
  bookmarks,
  insights,
  currentTime,
  activeTab,
  onTabChange,
  onSeek,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onRequestBookmark,
  onEditBookmark,
  creatingNote,
  videoId,
  videoTitle,
  courseId,
  aiDraftSeed,
}: VideoSidePanelProps) {
  const t = useTranslations('video.panels');
  const [aiMode, setAiMode] = useState<AiChatMode>('rag');
  const [aiScope, setAiScope] = useState<AiScopeConfig>({
    scope: 'document',
    documentId: videoId,
    courseId,
    semanticEnabled: true,
  });
  const [aiDraft, setAiDraft] = useState('');
  const [aiConversationId, setAiConversationId] = useState<ID | undefined>();

  useEffect(() => {
    setAiScope((current) => ({ ...current, scope: 'document', documentId: videoId, courseId }));
  }, [videoId, courseId]);

  useEffect(() => {
    if (aiDraftSeed) setAiDraft(aiDraftSeed);
  }, [aiDraftSeed]);

  /** Hỏi AI về đúng đoạn transcript đang xem (mốc 3, mục 8) */
  const askAboutLine = useCallback(
    (line: TranscriptLike) => {
      setAiDraft(t('aiAskLine', { time: formatTimecode(line.startSeconds) }));
      onTabChange('ai');
    },
    [onTabChange, t],
  );

  return (
    <Tabs value={activeTab} onValueChange={(value) => onTabChange(value as VideoSidePanelTab)} className="flex h-full flex-col">
      <TabsList className="grid w-full grid-cols-4">
        <TabsTrigger value="chapters" className="text-xs">
          <ListTree className="size-3.5" aria-hidden="true" />
          <span className="sr-only xl:not-sr-only xl:ml-1">{t('chapters')}</span>
        </TabsTrigger>
        <TabsTrigger value="transcript" className="text-xs">
          <Languages className="size-3.5" aria-hidden="true" />
          <span className="sr-only xl:not-sr-only xl:ml-1">{t('transcript')}</span>
        </TabsTrigger>
        <TabsTrigger value="notes" className="text-xs">
          <NotebookPen className="size-3.5" aria-hidden="true" />
          <span className="sr-only xl:not-sr-only xl:ml-1">{t('notes')}</span>
          {notes.length > 0 ? <span className="ml-1 tabular-nums text-muted-foreground">{notes.length}</span> : null}
        </TabsTrigger>
        <TabsTrigger value="ai" className="text-xs">
          <Sparkles className="size-3.5" aria-hidden="true" />
          <span className="sr-only xl:not-sr-only xl:ml-1">{t('ai')}</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="chapters" className="mt-3 flex-1 overflow-y-auto">
        {chapters.length === 0 ? (
          <EmptyState icon={<ListTree className="size-6" />} title={t('noChapters')} description={t('noChaptersHint')} />
        ) : (
          <ul className="space-y-2">
            {chapters.map((chapter) => {
              const isCurrent = currentTime >= chapter.startSeconds && currentTime < chapter.endSeconds;
              return (
                <li key={chapter.id}>
                  <button
                    type="button"
                    onClick={() => onSeek(chapter.startSeconds)}
                    className={cn(
                      'w-full rounded-xl border p-3 text-left transition-colors hover:bg-accent',
                      isCurrent ? 'border-primary/50 bg-primary/5' : 'border-border',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {chapter.index !== undefined ? `${chapter.index + 1}. ` : (chapter as unknown as { orderIndex?: number }).orderIndex !== undefined ? `${(chapter as unknown as { orderIndex?: number }).orderIndex}. ` : ''}
                        {chapter.title}
                      </span>
                      <Badge variant="secondary" className="shrink-0 font-normal tabular-nums">
                        {formatTimecode(chapter.startSeconds)}
                      </Badge>
                    </div>
                    {chapter.summary ? <p className="mt-1 text-xs text-muted-foreground">{chapter.summary}</p> : null}
                    {chapter.keyPoints && chapter.keyPoints.length > 0 ? (
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                        {chapter.keyPoints.slice(0, 3).map((point) => (
                          <li key={point}>{point}</li>
                        ))}
                      </ul>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="transcript" className="mt-3 flex-1 overflow-hidden">
        <TranscriptPanel transcript={transcript} currentTime={currentTime} onSeek={onSeek} onAskAi={askAboutLine} />
      </TabsContent>

      <TabsContent value="notes" className="mt-3 flex-1 space-y-3 overflow-y-auto">
        <div className="space-y-2 rounded-xl border border-border p-3">
          <Label htmlFor="video-note" className="text-xs">
            {t('noteAt', { time: formatTimecode(currentTime) })}
          </Label>
          <NoteComposer
            key={`composer-${creatingNote ? 'open' : 'closed'}`}
            autoFocus={creatingNote}
            currentTime={currentTime}
            onSubmit={(content, timeSeconds) => onCreateNote({ content, timeSeconds })}
          />
        </div>

        {notes.length === 0 ? (
          <EmptyState
            icon={<NotebookPen className="size-6" />}
            title={t('noNotes')}
            description={t('noNotesHint')}
          />
        ) : (
          <ul className="space-y-2">
            {notes
              .slice()
              .sort((a, b) => a.timeSeconds - b.timeSeconds)
              .map((note) => (
                <NoteRow
                  key={note.id}
                  note={note}
                  onSeek={onSeek}
                  onUpdate={onUpdateNote}
                  onDelete={onDeleteNote}
                />
              ))}
          </ul>
        )}

        <div className="space-y-2 rounded-xl border border-border p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Bookmark className="size-3.5" aria-hidden="true" />
            {t('bookmarksTitle', { count: bookmarks.length })}
          </p>
          {bookmarks.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('noBookmarks')}</p>
          ) : (
            <ul className="space-y-1.5">
              {bookmarks.map((bookmark) => {
                const bTime = bookmark.timeSeconds ?? (bookmark as unknown as { positionSeconds?: number }).positionSeconds ?? 0;
                const bLabel = bookmark.label || (bookmark as unknown as { note?: string }).note || 'Điểm ghi nhớ';
                return (
                  <li key={bookmark.id} className="flex items-center gap-2 rounded-lg border border-border p-2">
                    <button
                      type="button"
                      onClick={() => onSeek(bTime)}
                      className="shrink-0 rounded-md bg-secondary px-1.5 py-0.5 text-xs font-medium tabular-nums hover:bg-secondary/70"
                    >
                      {formatTimecode(bTime)}
                    </button>
                    <span className="min-w-0 flex-1 truncate text-xs">{bLabel}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={t('editBookmark')}
                      onClick={() => onEditBookmark(bookmark)}
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => onRequestBookmark(currentTime)}>
            <Plus className="size-3.5" aria-hidden="true" />
            {t('addBookmark')}
          </Button>
        </div>
      </TabsContent>

      <TabsContent value="ai" className="mt-3 flex-1 space-y-4 overflow-y-auto">
        <AdvisorChat
          conversationId={aiConversationId}
          onConversationCreated={setAiConversationId}
          mode={aiMode}
          onModeChange={setAiMode}
          scope={aiScope}
          onScopeChange={setAiScope}
          context={{
            documentId: videoId,
            documentTitle: videoTitle,
            documentKind: 'video',
            timeSeconds: Math.floor(currentTime),
            courseId,
          }}
          defaultCourseId={courseId}
          draft={aiDraft}
          onDraftChange={setAiDraft}
          compact
        />

        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{t('insightsTitle')}</p>
          {insights.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('noInsights')}</p>
          ) : (
            <ul className="space-y-2">
              {insights.map((insight) => (
                <li key={insight.id} className="rounded-xl border border-border p-2.5">
                  <button type="button" onClick={() => onSeek(insight.timeSeconds)} className="w-full text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{insight.title}</span>
                      <Badge variant="secondary" className="shrink-0 font-normal tabular-nums">
                        {insight.timeLabel || formatTimecode(insight.timeSeconds)}
                      </Badge>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      <MarkdownContent content={insight.content} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </TabsContent>
    </Tabs>
  );
}

/** Khung transcript có tìm kiếm, tự cuộn và bấm để tua */
function TranscriptPanel({
  transcript,
  currentTime,
  onSeek,
  onAskAi,
}: {
  transcript: TranscriptLike[];
  currentTime: number;
  onSeek: (seconds: number) => void;
  onAskAi?: (line: TranscriptLike) => void;
}) {
  const t = useTranslations('video.panels');
  const [query, setQuery] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasTranslation = transcript.some((line) => Boolean(line.translatedText));

  const currentIndex = useMemo(() => {
    let index = -1;
    transcript.forEach((line, position) => {
      if (currentTime >= line.startSeconds) index = position;
    });
    return index;
  }, [transcript, currentTime]);

  const visible = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return transcript;
    return transcript.filter(
      (line) =>
        line.text.toLowerCase().includes(keyword) || (line.translatedText?.toLowerCase().includes(keyword) ?? false),
    );
  }, [transcript, query]);

  useEffect(() => {
    if (!autoScroll || query.trim()) return;
    const container = containerRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>(`[data-line="${currentIndex}"]`);
    active?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [currentIndex, autoScroll, query]);

  const handleSeek = useCallback((seconds: number) => onSeek(seconds), [onSeek]);

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('transcriptSearch')}
          aria-label={t('transcriptSearch')}
          className="h-9 pl-8 text-xs"
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <label className="flex items-center gap-1.5">
          <Switch checked={autoScroll} onCheckedChange={setAutoScroll} className="scale-75" />
          {t('autoScroll')}
        </label>
        {hasTranslation ? (
          <label className="flex items-center gap-1.5">
            <Switch checked={showTranslation} onCheckedChange={setShowTranslation} className="scale-75" />
            {t('showTranslation')}
          </label>
        ) : null}
      </div>

      <div ref={containerRef} className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
        {visible.length === 0 ? (
          <p className="p-3 text-xs text-muted-foreground">{t('transcriptEmpty')}</p>
        ) : (
          visible.map((line) => {
            const globalIndex = transcript.indexOf(line);
            const isCurrent = globalIndex === currentIndex;
            return (
              <div
                key={line.id}
                data-line={globalIndex}
                className={cn(
                  'group flex items-start gap-1 rounded-lg p-2 text-xs transition-colors',
                  isCurrent ? 'bg-primary/10 ring-1 ring-primary/40' : 'hover:bg-accent',
                )}
              >
                <button
                  type="button"
                  onClick={() => handleSeek(line.startSeconds)}
                  className="flex flex-1 gap-2 text-left"
                >
                  <span className="shrink-0 tabular-nums text-muted-foreground">{formatTimecode(line.startSeconds)}</span>
                  <span className="flex-1">
                    {showTranslation && line.translatedText ? line.translatedText : line.text}
                  </span>
                  {isCurrent ? <ChevronRight className="size-3.5 shrink-0 text-primary" aria-hidden="true" /> : null}
                </button>
                {onAskAi ? (
                  <button
                    type="button"
                    aria-label={t('aiAskLineAria')}
                    title={t('aiAskLineAria')}
                    className="shrink-0 rounded-md p-1 text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
                    onClick={() => onAskAi(line)}
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/** Ô soạn ghi chú theo thời điểm */
function NoteComposer({
  currentTime,
  autoFocus,
  onSubmit,
}: {
  currentTime: number;
  autoFocus?: boolean;
  onSubmit: (content: string, timeSeconds: number) => void;
}) {
  const t = useTranslations('video.panels');
  const [content, setContent] = useState('');
  const [seconds, setSeconds] = useState(Math.max(0, Math.floor(currentTime)));

  useEffect(() => {
    setSeconds(Math.max(0, Math.floor(currentTime)));
  }, [currentTime]);

  return (
    <div className="space-y-2">
      <Textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        rows={2}
        autoFocus={autoFocus}
        placeholder={t('notePlaceholder')}
        aria-label={t('notePlaceholder')}
      />
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <Input
            type="number"
            min={0}
            value={seconds}
            onChange={(event) => setSeconds(Math.max(0, Math.floor(Number(event.target.value) || 0)))}
            aria-label={t('noteTime')}
            className="h-8 w-20 tabular-nums"
          />
        </div>
        <Button
          size="sm"
          className="ml-auto gap-1.5"
          disabled={!content.trim()}
          onClick={() => {
            onSubmit(content.trim(), seconds);
            setContent('');
          }}
        >
          <Plus className="size-3.5" aria-hidden="true" />
          {t('addNote')}
        </Button>
      </div>
    </div>
  );
}

/** Một dòng ghi chú, sửa tại chỗ */
function NoteRow({
  note,
  onSeek,
  onUpdate,
  onDelete,
}: {
  note: VideoTimestampNote;
  onSeek: (seconds: number) => void;
  onUpdate: (noteId: string, content: string) => void;
  onDelete: (noteId: string) => void;
}) {
  const t = useTranslations('video.panels');
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(note.content);

  return (
    <li className="rounded-xl border border-border p-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSeek(note.timeSeconds)}
          className="rounded-md bg-secondary px-1.5 py-0.5 text-xs font-medium tabular-nums hover:bg-secondary/70"
        >
          {formatTimecode(note.timeSeconds)}
        </button>
        <span className="text-[11px] text-muted-foreground">{formatRelative(note.updatedAt)}</span>
      </div>

      {editing ? (
        <div className="mt-1.5 space-y-1.5">
          <Textarea value={value} onChange={(event) => setValue(event.target.value)} rows={2} aria-label={t('editNote')} />
          <div className="flex justify-end gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              {t('cancel')}
            </Button>
            <Button
              size="sm"
              disabled={!value.trim()}
              onClick={() => {
                onUpdate(note.id, value.trim());
                setEditing(false);
              }}
            >
              {t('save')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm whitespace-pre-wrap">{note.content}</p>
          <div className="mt-1 flex justify-end gap-1">
            <Button variant="ghost" size="icon" className="size-6" aria-label={t('editNote')} onClick={() => setEditing(true)}>
              <Pencil className="size-3" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-6 text-destructive"
              aria-label={t('deleteNote')}
              onClick={() => onDelete(note.id)}
            >
              <Trash2 className="size-3" aria-hidden="true" />
            </Button>
          </div>
        </>
      )}
    </li>
  );
}
