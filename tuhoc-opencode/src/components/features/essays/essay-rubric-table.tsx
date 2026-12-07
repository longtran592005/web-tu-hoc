'use client';

import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { RubricCriterion, RubricScore } from '@/types';

export interface RubricTableProps {
  criteria: RubricCriterion[];
  /** Điểm theo từng tiêu chí (nếu đã có) */
  scores?: RubricScore[];
  /** `edit` = giảng viên chỉnh từng tiêu chí */
  mode?: 'view' | 'edit';
  /** Bắt buộc khi `mode === 'edit'` */
  onChange?: (scores: RubricScore[]) => void;
  className?: string;
}

/**
 * Bảng tiêu chí chấm tự luận (mốc 5, mục 5).
 *
 * Sinh viên thấy tiêu chí + điểm AI đề xuất; giảng viên sửa được từng tiêu chí và
 * ghi chú. Điểm tổng luôn được tính lại từ các tiêu chí để tránh lệch số.
 */
export function RubricTable({ criteria, scores, mode = 'view', onChange, className }: RubricTableProps) {
  const t = useTranslations('essays.rubric');

  const scoreOf = (criterionId: string): RubricScore | undefined => scores?.find((score) => score.criterionId === criterionId);

  const update = (criterion: RubricCriterion, patch: Partial<RubricScore>) => {
    if (!onChange) return;
    const existing: RubricScore = scoreOf(criterion.id) ?? {
      criterionId: criterion.id,
      points: 0,
      comment: '',
    };
    const next = criteria.map((item) =>
      item.id === criterion.id ? { ...existing, ...patch } : scoreOf(item.id) ?? { criterionId: item.id, points: 0, comment: '' },
    );
    onChange(next);
  };

  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full border-collapse text-sm" aria-label={t('caption')}>
        <caption className="sr-only">{t('caption')}</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="px-2 py-2">
              {t('criteria')}
            </th>
            <th scope="col" className="px-2 py-2">
              {t('description')}
            </th>
            <th scope="col" className="w-28 px-2 py-2 text-right">
              {t('points')}
            </th>
            {mode === 'view' ? (
              <th scope="col" className="px-2 py-2 text-right">
                {t('aiSuggested')}
              </th>
            ) : null}
            {mode === 'view' ? <th scope="col" className="px-2 py-2">{t('comment')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {criteria.map((criterion) => {
            const score = scoreOf(criterion.id);
            return (
              <tr key={criterion.id} className="border-b border-border/60 align-top">
                <td className="px-2 py-2">
                  <p className="font-medium">{criterion.name}</p>
                  <p className="text-xs text-muted-foreground">{t('weight', { value: Math.round(criterion.weight * 100) })}</p>
                </td>
                <td className="px-2 py-2 text-xs text-muted-foreground">{criterion.description}</td>
                <td className="px-2 py-2 text-right">
                  {mode === 'edit' ? (
                    <Input
                      type="number"
                      min={0}
                      max={criterion.maxPoints}
                      step={0.5}
                      value={score?.points ?? 0}
                      aria-label={t('pointsFor', { name: criterion.name, max: criterion.maxPoints })}
                      onChange={(event) => {
                        const raw = Number(event.target.value);
                        const points = Number.isFinite(raw) ? Math.max(0, Math.min(criterion.maxPoints, raw)) : 0;
                        update(criterion, { points });
                      }}
                      className="ms-auto h-8 w-20 text-right"
                    />
                  ) : (
                    <span className="tabular-nums">
                      {score ? score.points : '—'} / {criterion.maxPoints}
                    </span>
                  )}
                  {mode === 'edit' ? <span className="ms-1 text-xs text-muted-foreground">/ {criterion.maxPoints}</span> : null}
                </td>
                {mode === 'view' ? (
                  <td className="px-2 py-2 text-right tabular-nums text-xs text-muted-foreground">
                    {score?.aiSuggestedPoints !== undefined ? `${score.aiSuggestedPoints} / ${criterion.maxPoints}` : '—'}
                  </td>
                ) : null}
                {mode === 'view' ? <td className="px-2 py-2 text-xs text-muted-foreground">{score?.comment ?? '—'}</td> : null}
                {mode === 'edit' ? (
                  <td className="px-2 py-2" colSpan={1}>
                    <Textarea
                      rows={2}
                      value={score?.comment ?? ''}
                      aria-label={t('commentFor', { name: criterion.name })}
                      onChange={(event) => update(criterion, { comment: event.target.value })}
                      className="min-w-56 text-xs"
                    />
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
