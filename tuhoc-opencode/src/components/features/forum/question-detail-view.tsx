'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, Eye, MessageSquareReply, ShieldCheck, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { forumService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Icon } from '@/components/common/icon';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/use-auth';
import type { ForumAnswer } from '@/types';

/** Khối chữ cái đầu khi chưa có ảnh đại diện */
function AuthorInitials({ name, className }: { name?: string; className?: string }) {
  const safeName = (name || '').trim();
  const initials = safeName
    ? safeName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase()
    : 'U';

  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary', className)} aria-hidden="true">
      {initials}
    </span>
  );
}

/**
 * **Trang chi tiết câu hỏi** (mốc 6, mục 3):
 *  - bình chọn câu hỏi/câu trả lời (một phiếu mỗi người, đổi được hướng);
 *  - trả lời; AI gợi ý trả lời — **tốn 1 lượt AI** (móc 3, dùng ConfirmDialog);
 *  - chọn đáp án: chỉ NGƯỜI HỎI được chọn, KHÔNG tự chọn đáp án của chính mình,
 *    đáp án AI chỉ để tham khảo — phần thưởng 50 XP trao cho NGƯỜI VIẾT.
 */

export function QuestionDetailView({ questionId }: { questionId: string }) {
  const t = useTranslations('forum.detail');
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [answerDraft, setAnswerDraft] = useState('');
  const [aiConfirmOpen, setAiConfirmOpen] = useState(false);
  const [acceptTarget, setAcceptTarget] = useState<ForumAnswer | null>(null);

  const detail = useQuery({
    queryKey: ['forum', 'question', questionId],
    queryFn: () => forumService.getQuestion(questionId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['forum', 'question', questionId] });
    void queryClient.invalidateQueries({ queryKey: ['forum', 'questions'] });
  };

  const voteQuestion = useMutation({
    mutationFn: (value: 'up' | 'down' | null) => forumService.vote({ targetId: questionId, targetType: 'question', value }),
    onSuccess: invalidate,
  });

  const voteAnswer = useMutation({
    mutationFn: ({ answerId, value }: { answerId: string; value: 'up' | 'down' | null }) =>
      forumService.vote({ targetId: answerId, targetType: 'answer', value }),
    onSuccess: invalidate,
  });

  const createAnswer = useMutation({
    mutationFn: () => forumService.createAnswer({ questionId, content: answerDraft.trim() }),
    onSuccess: () => {
      setAnswerDraft('');
      invalidate();
      toast.success(t('answerPosted'));
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('answerFailed');
      toast.error(message);
    },
  });

  const suggestAi = useMutation({
    mutationFn: () => forumService.suggestAiAnswer(questionId),
    onSuccess: (result) => {
      setAiConfirmOpen(false);
      invalidate();
      toast.success(t('aiAnswerDone', { remaining: result.remaining }), {
        description: t('aiAnswerNote'),
      });
    },
    onError: (error: unknown) => {
      setAiConfirmOpen(false);
      const message = error instanceof Error ? error.message : t('aiAnswerFailed');
      toast.error(message);
    },
  });

  const accept = useMutation({
    mutationFn: (answerId: string) => forumService.acceptAnswer(questionId, answerId),
    onSuccess: () => {
      setAcceptTarget(null);
      invalidate();
      toast.success(t('acceptedToast', { xp: 50 }));
    },
    onError: (error: unknown) => {
      setAcceptTarget(null);
      const message = error instanceof Error ? error.message : t('acceptFailed');
      toast.error(message);
    },
  });

  if (detail.isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4">
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-40" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  const data = detail.data;
  if (!data) {
    return (
      <Card>
        <CardContent className="py-16 text-center text-sm text-muted-foreground">{t('notFound')}</CardContent>
      </Card>
    );
  }

  /* ForumQuestionDetail "là" câu hỏi — tách phần bổ sung ra, phần còn lại là câu hỏi */
  const { answers = [], relatedQuestions = [], ...question } = data;
  const hasAccepted = answers.some((answer) => answer.isAccepted);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 pb-10">
      <PageHeader
        eyebrow={question.courseName}
        title={question.title}
        description={undefined}
      />

      {/* -------------------- Nội dung câu hỏi -------------------- */}
      <Card>
        <CardContent className="space-y-4 py-5">
          <div className="flex flex-wrap items-center gap-2">
            {question.solved ? (
              <Badge variant="outline" className="gap-1 border-success/40 text-success-foreground">
                <CheckCircle2 className="size-3" aria-hidden="true" />{t('solvedBadge')}
              </Badge>
            ) : null}
            {question.teacherVerified ? (
              <Badge variant="outline" className="gap-1 border-primary/40 text-primary">
                <ShieldCheck className="size-3" aria-hidden="true" />{t('verifiedBadge')}
              </Badge>
            ) : null}
            {question.tags.map((tag) => (
              <span key={tag} className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">#{tag}</span>
            ))}
          </div>

          <div className="whitespace-pre-line text-sm leading-relaxed">{question.content}</div>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <AuthorInitials name={(question.author as { fullName?: string; name?: string })?.fullName || (question.author as { fullName?: string; name?: string })?.name || ''} className="size-6" />
              {(question.author as { fullName?: string; name?: string })?.fullName || (question.author as { fullName?: string; name?: string })?.name || 'Thành viên'}
              {question.author.className ? ` · ${question.author.className}` : ''}
              {' · '}
              {formatRelative(question.createdAt)}
            </span>
            <span className="flex items-center gap-3 tabular-nums">
              <span className="flex items-center gap-1"><Eye className="size-3.5" aria-hidden="true" />{question.viewCount}</span>
            </span>
          </div>
        </CardContent>
      </Card>

      {/* -------------------- Danh sách câu trả lời -------------------- */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold">
          {t('answersCount', { count: answers.length })}
          {hasAccepted ? <Badge variant="outline" className="ml-2 border-success/40 text-success-foreground">{t('hasAccepted')}</Badge> : null}
        </h2>

        {answers.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">{t('noAnswers')}</CardContent>
          </Card>
        ) : (
          answers.map((answer) => (
            <AnswerCard
              key={answer.id}
              answer={answer}
              questionAuthorId={question.author.id}
              currentUserId={user?.id ?? ''}
              pending={accept.isPending || voteAnswer.isPending}
              onVote={(value) => voteAnswer.mutate({ answerId: answer.id, value })}
              onAccept={() => setAcceptTarget(answer)}
            />
          ))
        )}
      </div>

      {/* -------------------- Trả lời -------------------- */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('composeAnswer')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={answerDraft}
            onChange={(event) => setAnswerDraft(event.target.value)}
            placeholder={t('composePlaceholder')}
            rows={4}
            maxLength={4000}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-violet/40 text-violet"
              onClick={() => setAiConfirmOpen(true)}
              aria-label={t('aiAnswerCta')}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              {t('aiAnswerCta')}
            </Button>
            <Button
              size="sm"
              disabled={answerDraft.trim().length < 10 || createAnswer.isPending}
              onClick={() => createAnswer.mutate()}
            >
              <MessageSquareReply className="size-3.5" aria-hidden="true" />
              {createAnswer.isPending ? t('posting') : t('postAnswer')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* -------------------- Câu hỏi liên quan -------------------- */}
      {relatedQuestions.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('related')}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm">
              {relatedQuestions.slice(0, 5).map((related) => (
                <li key={related.id}>
                  <Link href={`/forum/${related.id}`} className="underline-offset-2 hover:underline">
                    {related.title}
                  </Link>
                  <span className="ml-1.5 text-xs text-muted-foreground">· {t('answerCount', { count: related.answerCount })}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {/* -------------------- Hộp thoại xác nhận -------------------- */}
      {/* AI gợi ý trả lời TỐN 1 LƯỢT AI (móc 3) — phải xác nhận trước khi đốt */}
      <ConfirmDialog
        open={aiConfirmOpen}
        onOpenChange={setAiConfirmOpen}
        title={t('aiConfirm.title')}
        description={t('aiConfirm.description')}
        confirmLabel={t('aiConfirm.confirm')}
        cancelLabel={t('aiConfirm.cancel')}
        loading={suggestAi.isPending}
        onConfirm={() => suggestAi.mutate()}
      />

      {/* Kiểm soát chọn đáp án: chỉ người hỏi, không tự chọn, không chọn AI */}
      <ConfirmDialog
        open={acceptTarget !== null}
        onOpenChange={(open) => {
          if (!open) setAcceptTarget(null);
        }}
        title={t('acceptConfirm.title')}
        description={t('acceptConfirm.description', { author: (acceptTarget?.author as { fullName?: string; name?: string })?.fullName || (acceptTarget?.author as { fullName?: string; name?: string })?.name || '' })}
        confirmLabel={t('acceptConfirm.confirm')}
        cancelLabel={t('acceptConfirm.cancel')}
        loading={accept.isPending}
        onConfirm={() => {
          if (acceptTarget) accept.mutate(acceptTarget.id);
        }}
      />
    </div>
  );
}

function AnswerCard({
  answer,
  questionAuthorId,
  currentUserId,
  pending,
  onVote,
  onAccept,
}: {
  answer: ForumAnswer;
  questionAuthorId: string;
  currentUserId: string;
  pending: boolean;
  onVote: (value: 'up' | 'down' | null) => void;
  onAccept: () => void;
}) {
  const t = useTranslations('forum.detail');
  const isOwnQuestion = questionAuthorId && questionAuthorId === currentUserId;

  /* Luật chọn đáp án (mục 1): chỉ NGƯỜI HỎI chọn; không tự chọn đáp án do
     chính mình viết; đáp án AI không được chọn và không sinh XP. */
  const acceptDisabledReason = !answer.isAiGenerated && currentUserId === questionAuthorId && answer.author.id === currentUserId
    ? t('acceptTooltip.self')
    : answer.isAiGenerated
      ? t('acceptTooltip.ai')
      : !isOwnQuestion
        ? t('acceptTooltip.notOwner')
        : answer.isAccepted
          ? t('acceptTooltip.already')
          : null;
  const acceptTooltip = acceptDisabledReason ?? t('acceptTooltip.default');
  const canAccept = isOwnQuestion && !answer.isAccepted && !answer.isAiGenerated && answer.author.id !== currentUserId;

  return (
    <Card className={cn(answer.isAccepted && 'border-success/50')}>
      <CardContent className="flex gap-4 py-4">
        <div className="flex w-10 shrink-0 flex-col items-center gap-1">
          <Button variant="ghost" size="icon" className="size-7" aria-label={t('vote.up')} disabled={pending} onClick={() => onVote('up')}>
            <ThumbsUp className={cn('size-3.5', answer.userVote === 'up' && 'text-success-foreground')} aria-hidden="true" />
          </Button>
          <span className={cn('text-xs font-medium tabular-nums', answer.voteCount > 0 ? 'text-success-foreground' : 'text-muted-foreground')}>
            {answer.voteCount}
          </span>
          <Button variant="ghost" size="icon" className="size-7" aria-label={t('vote.down')} disabled={pending} onClick={() => onVote('down')}>
            <ThumbsDown className={cn('size-3.5', answer.userVote === 'down' && 'text-destructive')} aria-hidden="true" />
          </Button>
        </div>

        <div className={cn('min-w-0 flex-1 space-y-2', answer.isAiGenerated && 'rounded-lg border border-violet/30 bg-violet/5 p-3')}>
          {answer.isAiGenerated ? (
            <Badge variant="outline" className="gap-1 border-violet/40 text-violet">
              <Sparkles className="size-3" aria-hidden="true" />
              {t('aiAnswerBadge')}
            </Badge>
          ) : null}
          {answer.isTeacherVerified ? (
            <Badge variant="outline" className="gap-1 border-primary/40 text-primary">
              <ShieldCheck className="size-3" aria-hidden="true" />
              {t('verifiedBadge')}
            </Badge>
          ) : null}
          {answer.isAccepted ? (
            <Badge variant="outline" className="gap-1 border-success/40 text-success-foreground">
              <Award className="size-3" aria-hidden="true" />
              {t('acceptedBadge')}
            </Badge>
          ) : null}

          <div className="whitespace-pre-line text-sm leading-relaxed">{answer.content}</div>

          {answer.citations && answer.citations.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {answer.citations.map((citation) => (
                <li key={`${citation.documentId}-${citation.pageNumber ?? 0}`}>
                  <Link href={`/documents/${citation.documentId}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground underline-offset-2 hover:underline">
                    <Icon name="file-text" className="size-3" />
                    {citation.title}
                    {citation.pageNumber ? ` · tr.${citation.pageNumber}` : ''}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <AuthorInitials name={answer.isAiGenerated ? 'AI' : (answer.author as { fullName?: string; name?: string })?.fullName || (answer.author as { fullName?: string; name?: string })?.name || ''} className="size-5" />
              {answer.isAiGenerated ? t('aiAuthor') : (answer.author as { fullName?: string; name?: string })?.fullName || (answer.author as { fullName?: string; name?: string })?.name || 'Thành viên'}
              {' · '}
              {formatRelative(answer.createdAt)}
            </span>

            {isOwnQuestion ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    variant={answer.isAccepted ? 'outline' : 'default'}
                    disabled={!canAccept || pending}
                    className={cn('gap-1', answer.isAccepted && 'border-success/40 text-success-foreground')}
                    onClick={onAccept}
                    aria-label={t('acceptCta')}
                  >
                    {answer.isAccepted ? t('acceptedLabel') : t('acceptCta')}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{acceptTooltip}</TooltipContent>
              </Tooltip>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="sm" variant="outline" disabled aria-label={t('acceptCta')}>
                    <Award className="size-3.5" aria-hidden="true" />
                    {t('acceptOwnerOnly')}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('acceptTooltip.notOwner')}</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
