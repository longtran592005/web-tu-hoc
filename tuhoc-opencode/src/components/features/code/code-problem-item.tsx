'use client';

import { CheckCircle2, Circle, Clock3, Loader2, PlayCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CODE_LANGUAGE_LABEL } from '@/services/mock/data/code';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { JudgeKindBadge } from '@/components/common/judge-kind-badge';
import { cn } from '@/lib/utils';
import type { CodeLanguage, CodeProblem } from '@/types';

const DIFFICULTY_CLASS: Record<CodeProblem['difficulty'], string> = {
  easy: 'border-success/40 bg-success/10 text-success',
  medium: 'border-warning/50 bg-warning/15 text-warning-foreground',
  hard: 'border-destructive/40 bg-destructive/10 text-destructive',
};

const STATUS_CLASS: Record<CodeProblem['userStatus'], string> = {
  'not-started': 'border-border bg-muted text-muted-foreground',
  attempted: 'border-warning/50 bg-warning/15 text-warning-foreground',
  solved: 'border-success/40 bg-success/10 text-success',
};

export interface CodeProblemItemProps {
  problem: CodeProblem;
  onOpen?: (problem: CodeProblem) => void;
  /** Vị trí tuyệt đối khi nằm trong danh sách ảo hoá */
  style?: React.CSSProperties;
  className?: string;
}

/**
 * Thẻ một bài luyện code trong danh sách (mốc 5, mục 2).
 *
 * Hiển thị rõ ba điều quan trọng với người học: **trạng thái của mình**, **cách
 * chấm** (thật hay mô phỏng) và **độ khó**. Không hé lộ test ẩn hay lời giải.
 */
export function CodeProblemItem({ problem, onOpen, style, className }: CodeProblemItemProps) {
  const t = useTranslations('code');

  const raw = problem as Record<string, any>;
  const userStatus: CodeProblem['userStatus'] = problem.userStatus ?? (raw.isSolved ? 'solved' : 'not-started');
  const difficulty = problem.difficulty ?? 'easy';
  const languages: CodeLanguage[] = problem.languages ?? (raw.language ? [raw.language] : ['python']);
  const acceptanceRate = problem.acceptanceRate ?? 0.85;
  const averageAttempts = problem.averageAttempts ?? 1.5;
  const estimatedMinutes = problem.estimatedMinutes ?? 15;
  const isKid = Boolean(raw.isKid || problem.slug?.startsWith('kid-'));

  const StatusIcon = userStatus === 'solved' ? CheckCircle2 : userStatus === 'attempted' ? Loader2 : Circle;

  return (
    <Card className={cn('transition-shadow hover:shadow-soft', className)} style={style}>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn('grid size-6 shrink-0 place-items-center rounded-full border', STATUS_CLASS[userStatus] ?? STATUS_CLASS['not-started'])}
              title={t(`status.${userStatus}`)}
            >
              <StatusIcon className="size-3.5" aria-hidden="true" />
              <span className="sr-only">{t(`status.${userStatus}`)}</span>
            </span>
            <h3 className="truncate text-sm font-semibold">{problem.title}</h3>
            {isKid ? (
              <Badge variant="outline" className="shrink-0 border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-normal">
                👶 Thiếu nhi
              </Badge>
            ) : null}
            <Badge variant="outline" className={cn('shrink-0 font-normal', DIFFICULTY_CLASS[difficulty] ?? DIFFICULTY_CLASS.easy)}>
              {t(`difficulty.${difficulty}`)}
            </Badge>
          </div>

          <p className="truncate text-xs text-muted-foreground">
            {problem.courseShortName ?? problem.courseId ?? 'CS101'}
            {problem.chapterTitle ? ` · ${problem.chapterTitle}` : ''} · {problem.topic ?? 'Cơ bản'}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {languages.map((language) => (
              <Badge key={language} variant="secondary" className="font-normal">
                {CODE_LANGUAGE_LABEL[language as CodeLanguage] ?? language}
              </Badge>
            ))}
            {languages.includes('c') && raw.style !== 'function' ? (
              <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-normal">
                Kiểu nhập stdin (chưa dạng hàm)
              </Badge>
            ) : null}
            {languages.includes('sql') ? (
              <Badge variant="outline" className="border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-normal">
                Truy vấn SQLite
              </Badge>
            ) : null}
            <JudgeKindBadge kind={problem.judgeKind ?? 'real'} className="ms-1" />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>{t('list.acceptanceRate', { value: Math.round(acceptanceRate * 100) })}</span>
            <span>{t('list.attempts', { value: averageAttempts.toFixed(1) })}</span>
            <span className="inline-flex items-center gap-1">
              <Clock3 className="size-3" aria-hidden="true" />
              {t('list.minutes', { value: estimatedMinutes })}
            </span>
            {problem.userBestScore !== undefined ? (
              <span className="font-medium text-foreground">
                {t('list.bestScore', { value: problem.userBestScore })}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" variant={userStatus === 'solved' ? 'outline' : 'default'} onClick={() => onOpen?.(problem)}>
            <PlayCircle className="size-4" aria-hidden="true" />
            {userStatus === 'not-started' ? t('actions.start') : userStatus === 'attempted' ? t('actions.continue') : t('actions.review')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
