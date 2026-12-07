'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Database, Info, Lightbulb, ShieldAlert, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { buildExplainContext } from '@/lib/explain-guard';
import { CODE_LANGUAGE_LABEL } from '@/services/mock/data/code';
import { adminService, codeService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { MarkdownContent } from '@/components/common/markdown-content';
import { AiActionButton } from '@/components/common/ai-action-button';
import type { CodeErrorExplanation, CodeLanguage, CodeProblem } from '@/types';

export interface AiExplainPanelProps {
  problem: CodeProblem;
  language: CodeLanguage;
  code: string;
  /** Thông báo lỗi của lần chạy/nộp gần nhất */
  errorOutput: string;
  /** Gọi sau khi bấm để bảng kết quả/quota làm mới */
  onUsed?: (explanation: CodeErrorExplanation) => void;
}

export function AiExplainPanel({ problem, language, code, errorOutput, onUsed }: AiExplainPanelProps) {
  const t = useTranslations('code.aiExplain');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [explanation, setExplanation] = useState<CodeErrorExplanation | null>(null);
  const [disabledNotice, setDisabledNotice] = useState<string | null>(null);

  const { data: aiConfig } = useQuery({
    queryKey: ['ai-config', 'status'],
    queryFn: () => adminService.getAiConfig(),
    staleTime: 5_000,
  });

  const isFeatureDisabled = Boolean(aiConfig && (!aiConfig.enabled || !aiConfig.features.codeExplain));

  const context = useMemo(
    () => buildExplainContext({ language, problemTitle: problem.title, code, errorOutput }),
    [language, problem.title, code, errorOutput],
  );

  const mutation = useMutation({
    mutationFn: () =>
      codeService.explainError({
        problemId: problem.id,
        language,
        code,
        errorOutput,
        confirmCost: true,
      }),
    onSuccess: (result) => {
      setExplanation(result);
      onUsed?.(result);
      if (result.outOfQuota) {
        toast.warning(t('outOfQuotaToast'));
      } else if (result.fromCache) {
        toast.success(t('cacheToast'));
      } else {
        toast.success(t('successToast', { remaining: result.quotaRemaining }));
      }
    },
    onError: (err: any) => {
      const msg = err?.message ?? '';
      if (msg.includes('tắt') || msg.includes('bị tắt')) {
        setDisabledNotice('Tính năng AI giải thích lỗi đang tạm tắt.');
        toast.info('Tính năng AI giải thích lỗi đang tạm tắt');
      } else {
        toast.error(t('failed'));
      }
    },
  });

  return (
    <Card className="border-primary/30">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Zap className="size-4 text-primary" aria-hidden="true" />
              {t('title')}
            </CardTitle>
            {isFeatureDisabled ? (
              <Badge variant="outline" className="border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                Tạm tắt
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">{t('description')}</p>
        </div>
        <AiActionButton
          size="sm"
          hint={isFeatureDisabled ? 'Tính năng đang tạm tắt' : t('costHint')}
          disabled={mutation.isPending || isFeatureDisabled}
          onClick={() => setPreviewOpen(true)}
        >
          {mutation.isPending ? t('sending') : isFeatureDisabled ? 'Tạm tắt' : t('action')}
        </AiActionButton>
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        {isFeatureDisabled || disabledNotice ? (
          <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300" data-testid="ai-disabled-notice">
            <Info className="size-4 shrink-0" />
            <span>Tính năng AI giải thích lỗi đang tạm tắt bởi quản trị viên.</span>
          </div>
        ) : explanation ? (
          <ExplanationResult explanation={explanation} />
        ) : (
          <p className="text-xs text-muted-foreground">{t('empty')}</p>
        )}
      </CardContent>

      <ConfirmDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        title={t('previewTitle')}
        confirmLabel={t('previewConfirm')}
        loading={mutation.isPending}
        description={
          <span className="block space-y-3 text-start">
            <span className="block text-sm text-muted-foreground">{t('previewDescription')}</span>
            <span className="block space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('previewMeta')}</span>
              <span className="block font-mono text-xs">
                {t('previewMetaValue', {
                  language: CODE_LANGUAGE_LABEL[language],
                  title: problem.title,
                })}
              </span>
            </span>
            <span className="block space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('previewError', { start: context.startLine, end: context.endLine, total: context.totalLines })}
              </span>
              <span className="block max-h-32 overflow-auto rounded-lg border border-border bg-muted/30 p-2 font-mono text-xs whitespace-pre-wrap">
                {context.errorExcerpt}
              </span>
            </span>
            <span className="block space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('previewCode')}</span>
              <span className="block max-h-48 overflow-auto rounded-lg border border-border bg-muted/30 p-2 font-mono text-xs whitespace-pre">
                {context.codeExcerpt}
              </span>
            </span>
            <span className="flex items-center gap-2 text-xs text-warning-foreground">
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              {t('previewCost')}
            </span>
          </span>
        }
        onConfirm={() => {
          setPreviewOpen(false);
          mutation.mutate();
        }}
      />
    </Card>
  );
}

function ExplanationResult({ explanation }: { explanation: CodeErrorExplanation }) {
  const t = useTranslations('code.aiExplain');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="font-normal">
          {t(`errorType.${explanation.errorType}`)}
        </Badge>
        {explanation.outOfQuota ? (
          <Badge variant="outline" className="border-border bg-muted font-normal text-muted-foreground">
            <Info className="size-3" aria-hidden="true" />
            {t('badgeOutOfQuota')}
          </Badge>
        ) : explanation.fromCache ? (
          <Badge variant="outline" className="border-info/40 bg-info/10 font-normal text-info">
            <Database className="size-3" aria-hidden="true" />
            {t('badgeFromCache')}
          </Badge>
        ) : (
          <Badge variant="outline" className="border-success/40 bg-success/10 font-normal text-success">
            {t('badgeBilled')}
          </Badge>
        )}
        <span className="text-xs text-muted-foreground">{t('remaining', { count: explanation.quotaRemaining })}</span>
      </div>

      <MarkdownContent content={explanation.diagnosis} />

      {explanation.lineHints.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('lineHints')}</p>
          <ul className="space-y-1 text-xs">
            {explanation.lineHints.map((hint) => (
              <li key={`${hint.line}-${hint.note}`} className="flex gap-2">
                <Badge variant="secondary" className="font-mono font-normal">
                  {t('line', { line: hint.line })}
                </Badge>
                <span className="text-muted-foreground">{hint.note}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {explanation.guidingQuestions.length > 0 ? (
        <div className="space-y-1">
          <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Lightbulb className="size-3" aria-hidden="true" />
            {t('guidingQuestions')}
          </p>
          <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
            {explanation.guidingQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {explanation.conceptsToReview.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('conceptsToReview')}</p>
          <ul className="space-y-1 text-xs">
            {explanation.conceptsToReview.map((concept) => (
              <li key={concept.title} className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="font-normal">
                  {concept.name}
                </Badge>
                <span className="text-muted-foreground">{concept.title}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {explanation.refusedFullSolution ? (
        <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs text-warning-foreground">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {t('refused')}
        </p>
      ) : null}
    </div>
  );
}
