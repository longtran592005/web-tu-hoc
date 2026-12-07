'use client';

import { useState } from 'react';
import { AlertCircle, CheckCircle2, Flag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CodeBlock } from '@/components/common/code-block';
import { MarkdownContent } from '@/components/common/markdown-content';
import type { QuizAnswer, QuizQuestion } from '@/types';

/**
 * Khung hiển thị **một câu hỏi** dùng chung cho luyện tập, thi thử và kiểm tra
 * đầu vào. Hỗ trợ đầy đủ bàn phím: các lựa chọn là `<button role="radio">`, nên
 * `Tab` di chuyển và `Space`/`Enter` chọn được mà không cần chuột.
 */
export function QuizQuestionPanel({
  question,
  index,
  total,
  answer,
  onAnswer,
  onToggleFlag,
  revealed,
  disabled,
  showFlag = true,
}: {
  question: QuizQuestion;
  index: number;
  total: number;
  answer?: QuizAnswer;
  onAnswer: (next: Partial<QuizAnswer>) => void;
  onToggleFlag?: () => void;
  /** Đã hiện đáp án đúng & giải thích (luyện tập hiện ngay, thi hiện sau khi nộp) */
  revealed: boolean;
  disabled?: boolean;
  showFlag?: boolean;
}) {
  const t = useTranslations('quiz.question');
  const [reported, setReported] = useState(false);
  const selected = answer?.selectedOptionIds ?? [];
  const isMulti = question.type === 'multiple-choice';
  const isUnapproved = (question as { approved?: boolean }).approved === false;

  const choose = (optionId: string) => {
    if (disabled) return;
    if (isMulti) {
      onAnswer({
        selectedOptionIds: selected.includes(optionId)
          ? selected.filter((id) => id !== optionId)
          : [...selected, optionId],
      });
      return;
    }
    onAnswer({ selectedOptionIds: [optionId] });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="font-normal">
            {t('position', { index: index + 1, total })}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t(`difficulty.${question.difficulty}`)}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {question.topic}
          </Badge>
          {isMulti ? (
            <Badge variant="outline" className="border-violet-400/60 font-normal text-violet-600 dark:text-violet-300">
              {t('multipleHint')}
            </Badge>
          ) : null}
          {isUnapproved ? (
            <Badge variant="outline" className="border-amber-500/60 font-normal text-amber-700 dark:text-amber-300">
              Chưa được giảng viên duyệt
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {isUnapproved ? (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 text-xs text-muted-foreground"
              disabled={reported}
              onClick={() => {
                setReported(true);
                toast.success('Đã gửi báo lỗi nội dung tới giảng viên phụ trách môn.');
              }}
            >
              <AlertCircle className="size-3.5" aria-hidden="true" />
              {reported ? 'Đã báo lỗi' : 'Báo lỗi'}
            </Button>
          ) : null}
          {showFlag && onToggleFlag ? (
            <Button
              variant="ghost"
              size="sm"
              className={cn('gap-1.5', answer?.flagged ? 'text-warning-foreground' : 'text-muted-foreground')}
              onClick={onToggleFlag}
              aria-pressed={Boolean(answer?.flagged)}
            >
              <Flag className={cn('size-3.5', answer?.flagged && 'fill-current')} aria-hidden="true" />
              {answer?.flagged ? t('flagged') : t('flag')}
            </Button>
          ) : null}
        </div>
      </div>

      <MarkdownContent content={question.content} className="text-sm font-medium" />

      {question.codeSnippet ? (
        <CodeBlock code={question.codeSnippet} language={(question.codeLanguage as never) ?? 'javascript'} compact />
      ) : null}

      {question.type === 'fill-blank' ? (
        <div className="space-y-2">
          <label htmlFor={`answer-${question.id}`} className="text-xs text-muted-foreground">
            {t('fillLabel')}
          </label>
          <Input
            id={`answer-${question.id}`}
            value={answer?.answerText ?? ''}
            disabled={disabled}
            onChange={(event) => onAnswer({ answerText: event.target.value })}
            placeholder={t('fillPlaceholder')}
            className="max-w-md"
          />
          {revealed ? (
            <p className="text-xs text-success">{t('correctAnswer', { answer: question.correctAnswerText ?? '' })}</p>
          ) : null}
        </div>
      ) : (
        <div role="radiogroup" aria-label={t('optionsLabel')} className="space-y-2">
          {question.options.map((option) => {
            const isSelected = selected.includes(option.id);
            const showCorrect = revealed && option.isCorrect;
            const showWrong = revealed && isSelected && !option.isCorrect;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => choose(option.id)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors',
                  !revealed && isSelected && 'border-primary bg-primary/5',
                  !revealed && !isSelected && 'hover:border-primary/40 hover:bg-accent/40',
                  showCorrect && 'border-success bg-success/10',
                  showWrong && 'border-destructive bg-destructive/10',
                  revealed && !showCorrect && !showWrong && 'opacity-70',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium',
                    isSelected && !revealed && 'border-primary bg-primary text-primary-foreground',
                    showCorrect && 'border-success bg-success text-success-foreground',
                    showWrong && 'border-destructive bg-destructive text-destructive-foreground',
                  )}
                  aria-hidden="true"
                >
                  {showCorrect ? <CheckCircle2 className="size-3.5" /> : showWrong ? <AlertCircle className="size-3.5" /> : option.label.slice(0, 1).toUpperCase()}
                </span>
                <MarkdownContent content={option.label} className="min-w-0 flex-1 text-sm" />
              </button>
            );
          })}
        </div>
      )}

      {revealed ? (
        <div
          className={cn(
            'space-y-1.5 rounded-xl border p-3',
            isAnswerCorrect(question, answer) ? 'border-success/40 bg-success/10' : 'border-destructive/40 bg-destructive/10',
          )}
          role="status"
        >
          <p className={cn('flex items-center gap-1.5 text-sm font-medium', isAnswerCorrect(question, answer) ? 'text-success' : 'text-destructive')}>
            {isAnswerCorrect(question, answer) ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : (
              <AlertCircle className="size-4" aria-hidden="true" />
            )}
            {isAnswerCorrect(question, answer) ? t('correct') : t('incorrect')}
          </p>
          <div className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{t('explanationTitle')} </span>
            {/* Giải thích lưu sẵn trong bể câu hỏi — không gọi AI */}
            <MarkdownContent content={question.explanation} className="mt-1 text-xs" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Câu trả lời đúng hay sai — dùng cả ở chế độ luyện tập lẫn khi xem lại bài */
export function isAnswerCorrect(question: QuizQuestion, answer?: QuizAnswer): boolean {
  if (!answer) return false;
  if (question.type === 'fill-blank') {
    const expected = (question.correctAnswerText ?? '').trim().toLowerCase();
    const given = (answer.answerText ?? '').trim().toLowerCase();
    return expected.length > 0 && expected === given;
  }
  const correctIds = question.options.filter((option) => option.isCorrect).map((option) => option.id).sort();
  const selectedIds = [...answer.selectedOptionIds].sort();
  return correctIds.length === selectedIds.length && correctIds.every((id, index) => id === selectedIds[index]);
}
