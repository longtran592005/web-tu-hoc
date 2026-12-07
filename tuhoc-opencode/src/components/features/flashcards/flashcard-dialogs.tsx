'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Download, Trash2, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { FLASHCARD_IMPORT } from '@/lib/constants';
import { coursesService, flashcardsService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { CodeBlock } from '@/components/common/code-block';
import { MarkdownContent } from '@/components/common/markdown-content';
import type { DifficultyLevel, Flashcard, FlashcardDeck } from '@/types';

/* ============================ BỘ THẺ ============================ */

export function DeckFormDialog({
  open,
  onOpenChange,
  deck,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deck?: FlashcardDeck | null;
  onSaved?: (deck: FlashcardDeck) => void;
}) {
  const t = useTranslations('flashcards.deckForm');
  const queryClient = useQueryClient();
  const coursesQuery = useQuery({ queryKey: ['courses', 'list'], queryFn: () => coursesService.list() });

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [tags, setTags] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(deck?.name ?? '');
    setDescription(deck?.description ?? '');
    setCourseId(deck?.courseId ?? coursesQuery.data?.[0]?.id ?? '');
    setIsPublic(deck?.isPublic ?? false);
    setTags((deck?.tags ?? []).join(', '));
  }, [open, deck, coursesQuery.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        courseId,
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        isPublic,
      };
      return deck ? flashcardsService.updateDeck(deck.id, payload) : flashcardsService.createDeck(payload);
    },
    onSuccess: (saved) => {
      toast.success(deck ? t('updated') : t('created'));
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
      onSaved?.(saved);
      onOpenChange(false);
    },
    onError: () => toast.error(t('failed')),
  });

  const canSubmit = name.trim().length >= 3 && courseId.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{deck ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="deck-name">{t('name')}</Label>
            <Input id="deck-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deck-course">{t('course')}</Label>
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger id="deck-course">
                <SelectValue placeholder={t('coursePlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {(coursesQuery.data ?? []).map((course) => (
                  <SelectItem key={course.id} value={course.id}>
                    {course.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deck-description">{t('deckDescription')}</Label>
            <Textarea
              id="deck-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={300}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deck-tags">{t('tags')}</Label>
            <Input
              id="deck-tags"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder={t('tagsPlaceholder')}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">{t('isPublic')}</p>
              <p className="text-xs text-muted-foreground">{t('isPublicHint')}</p>
            </div>
            <Switch checked={isPublic} onCheckedChange={setIsPublic} aria-label={t('isPublic')} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button disabled={!canSubmit || mutation.isPending} onClick={() => mutation.mutate()}>
            {deck ? t('save') : t('create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ============================ THẺ ============================ */

const DIFFICULTIES: DifficultyLevel[] = ['easy', 'medium', 'hard'];

export function CardFormDialog({
  open,
  onOpenChange,
  deckId,
  card,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deckId: string;
  card?: Flashcard | null;
  onSaved?: () => void;
}) {
  const t = useTranslations('flashcards.cardForm');
  const queryClient = useQueryClient();

  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [hint, setHint] = useState('');
  const [extra, setExtra] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [tags, setTags] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFront(card?.front ?? '');
    setBack(card?.back ?? '');
    setHint(card?.hint ?? '');
    setExtra(card?.extra ?? '');
    setCodeSnippet(card?.codeSnippet ?? '');
    setTags((card?.tags ?? []).join(', '));
    setDifficulty(card?.difficulty ?? 'medium');
    setPreview(false);
  }, [open, card]);

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        deckId,
        front: front.trim(),
        back: back.trim(),
        hint: hint.trim() || undefined,
        extra: extra.trim() || undefined,
        codeSnippet: codeSnippet.trim() || undefined,
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        difficulty,
      };
      return card ? flashcardsService.updateCard(card.id, payload) : flashcardsService.createCard(payload);
    },
    onSuccess: () => {
      toast.success(card ? t('updated') : t('created'));
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
      onSaved?.();
      onOpenChange(false);
    },
    onError: () => toast.error(t('failed')),
  });

  const canSubmit = front.trim().length > 0 && back.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{card ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="card-front">{t('front')}</Label>
            <Textarea
              id="card-front"
              value={front}
              onChange={(event) => setFront(event.target.value)}
              rows={2}
              placeholder={t('frontPlaceholder')}
              maxLength={600}
            />
            <p className="text-[11px] text-muted-foreground">{t('markdownHint')}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="card-back">{t('back')}</Label>
            <Textarea
              id="card-back"
              value={back}
              onChange={(event) => setBack(event.target.value)}
              rows={3}
              placeholder={t('backPlaceholder')}
              maxLength={1200}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="card-hint">{t('hint')}</Label>
              <Input id="card-hint" value={hint} onChange={(event) => setHint(event.target.value)} maxLength={240} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="card-difficulty">{t('difficulty')}</Label>
              <Select value={difficulty} onValueChange={(value) => setDifficulty(value as DifficultyLevel)}>
                <SelectTrigger id="card-difficulty">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIFFICULTIES.map((level) => (
                    <SelectItem key={level} value={level}>
                      {t(`difficultyLevel.${level}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="card-tags">{t('tags')}</Label>
            <Input
              id="card-tags"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder={t('tagsPlaceholder')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="card-code">{t('code')}</Label>
            <Textarea
              id="card-code"
              value={codeSnippet}
              onChange={(event) => setCodeSnippet(event.target.value)}
              rows={3}
              className="font-mono text-xs"
              placeholder={t('codePlaceholder')}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setPreview((value) => !value)}>
              {preview ? t('hidePreview') : t('showPreview')}
            </Button>
            <span className="text-xs text-muted-foreground">{t('extraHint')}</span>
          </div>

          {preview ? (
            <div className="grid gap-3 rounded-xl border bg-muted/30 p-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Badge variant="secondary">{t('frontPreview')}</Badge>
                <MarkdownContent content={front || t('frontPlaceholder')} className="text-sm" />
              </div>
              <div className="space-y-2">
                <Badge variant="secondary">{t('backPreview')}</Badge>
                <MarkdownContent content={back || t('backPlaceholder')} className="text-sm" />
                {codeSnippet ? <CodeBlock code={codeSnippet} language="javascript" compact /> : null}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button disabled={!canSubmit || mutation.isPending} onClick={() => mutation.mutate()}>
            {card ? t('save') : t('create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ============================ NHẬP / XUẤT CSV ============================ */

interface ParsedRow {
  rowNumber: number;
  front: string;
  back: string;
  error?: string;
}

export function CsvImportDialog({
  open,
  onOpenChange,
  deckId,
  deckName,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deckId: string;
  deckName: string;
  onImported?: () => void;
}) {
  const t = useTranslations('flashcards.csv');
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [duplicateStrategy, setDuplicateStrategy] = useState<'skip' | 'overwrite' | 'duplicate'>('skip');
  const [rows, setRows] = useState<ParsedRow[]>([]);

  useEffect(() => {
    if (!open) {
      setContent('');
      setRows([]);
    }
  }, [open]);

  // Xem trước ngay trên trình duyệt: người học thấy lỗi từng dòng trước khi nhập
  useEffect(() => {
    if (!content.trim()) {
      setRows([]);
      return;
    }
    const lines = content.trim().split(/\r?\n/);
    const header = lines[0].toLowerCase();
    const hasHeader = header.includes('front') && header.includes('back');
    const body = hasHeader ? lines.slice(1) : lines;
    const parsed: ParsedRow[] = body.slice(0, FLASHCARD_IMPORT.maxRows).map((line, index) => {
      const separator = line.includes(';') && !line.includes(',') ? ';' : ',';
      const [front = '', back = '', hint = '', tags = ''] = line.split(separator).map((value) => value.trim());
      void hint;
      void tags;
      return {
        rowNumber: index + (hasHeader ? 2 : 1),
        front,
        back,
        error: !front || !back ? t('rowError') : undefined,
      };
    });
    setRows(parsed);
  }, [content, t]);

  const validCount = rows.filter((row) => !row.error).length;
  const errorCount = rows.length - validCount;

  const mutation = useMutation({
    mutationFn: () => flashcardsService.importCsv({ deckId, csvContent: content, duplicateStrategy }),
    onSuccess: (result) => {
      toast.success(
        t('result', { imported: result.imported, skipped: result.skipped, failed: result.failed }),
      );
      void queryClient.invalidateQueries({ queryKey: ['flashcards'] });
      onImported?.();
      onOpenChange(false);
    },
    onError: () => toast.error(t('failed')),
  });

  const exportMutation = useMutation({
    mutationFn: () => flashcardsService.exportCsv(deckId),
    onSuccess: (csv) => {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${deckName.replace(/[^\p{L}\p{N}]+/gu, '-')}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t('exported'));
    },
    onError: () => toast.error(t('failed')),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description', { columns: FLASHCARD_IMPORT.columns.join('; '), max: FLASHCARD_IMPORT.maxRows })}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="csv-content">{t('content')}</Label>
            <Textarea
              id="csv-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={7}
              className="font-mono text-xs"
              placeholder={'front,back,hint,tags\nĐịnh nghĩa đệ quy?,Hàm gọi lại chính nó với bài toán nhỏ hơn,,đệ-quy'}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="csv-duplicate">{t('duplicate')}</Label>
            <Select value={duplicateStrategy} onValueChange={(value) => setDuplicateStrategy(value as typeof duplicateStrategy)}>
              <SelectTrigger id="csv-duplicate" className="sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="skip">{t('duplicateSkip')}</SelectItem>
                <SelectItem value="overwrite">{t('duplicateOverwrite')}</SelectItem>
                <SelectItem value="duplicate">{t('duplicateAllow')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {rows.length > 0 ? (
            <div className="space-y-2 rounded-xl border p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="secondary">{t('preview', { count: rows.length })}</Badge>
                <span className="flex items-center gap-1 text-success">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" /> {t('valid', { count: validCount })}
                </span>
                {errorCount > 0 ? (
                  <span className="flex items-center gap-1 text-destructive">
                    <AlertTriangle className="size-3.5" aria-hidden="true" /> {t('invalid', { count: errorCount })}
                  </span>
                ) : null}
              </div>
              <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
                {rows.map((row) => (
                  <li key={row.rowNumber} className="flex items-start gap-2">
                    <span className="w-10 shrink-0 text-muted-foreground">#{row.rowNumber}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{row.front || <em className="text-destructive">{t('missingFront')}</em>}</span>
                      <span className="block truncate text-muted-foreground">{row.back}</span>
                    </span>
                    {row.error ? (
                      <span className="shrink-0 text-destructive">
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button
            variant="ghost"
            className="mr-auto gap-1.5"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate()}
          >
            <Download className="size-4" aria-hidden="true" />
            {t('export')}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button
            className="gap-1.5"
            disabled={validCount === 0 || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            <Upload className="size-4" aria-hidden="true" />
            {t('import', { count: validCount })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
