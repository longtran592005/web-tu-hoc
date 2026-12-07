'use client';

import { useTranslations } from 'next-intl';
import { MessagesSquare, Target } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/common/empty-state';
import { JudgeKindBadge } from '@/components/common/judge-kind-badge';
import { MarkdownContent } from '@/components/common/markdown-content';
import { HintPanel } from './hint-panel';
import { SubmissionHistory } from './submission-history';
import { TestResultTable } from './test-result-table';
import type { CodeLanguage, CodeProblemDetail, CodeSubmission, HintLevel } from '@/types';

export interface CodeStatementPanelProps {
  problem: CodeProblemDetail;
  language: CodeLanguage;
  submissions: CodeSubmission[];
  unlockingLevel: HintLevel | null;
  onUnlock: (level: HintLevel) => void;
  solution?: { code?: string; approach?: string; language: CodeLanguage } | undefined;
  solutionLoading?: boolean;
}

/**
 * Cột **đề bài** của trang luyện code (mốc 5, mục 3).
 *
 * Bốn thẻ: Đề bài, Gợi ý, Bài nộp và Thảo luận (diễn đàn mở ở mốc 6). Chỉ test
 * CÔNG KHAI được hiển thị; test ẩn do tầng dịch vụ giữ lại.
 */
export function CodeStatementPanel({
  problem,
  language,
  submissions,
  unlockingLevel,
  onUnlock,
  solution,
  solutionLoading = false,
}: CodeStatementPanelProps) {
  const t = useTranslations('code.statement');
  const raw = problem as Record<string, any>;
  const isKid = Boolean(raw.isKid || problem.slug?.startsWith('kid-'));
  const topicTags: string[] = raw.topicTags ?? (raw.tags ? (Array.isArray(raw.tags) ? raw.tags : [raw.tags]) : []);
  const timeLimitMs = raw.timeLimitMs ?? (problem.testCases?.[0]?.timeLimitMs ?? 2000);
  const memoryLimitMb = raw.memoryLimitMb ?? (problem.testCases?.[0]?.memoryLimitMb ?? 128);

  return (
    <Card>
      <CardHeader className="gap-3 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {isKid ? (
            <Badge variant="outline" className="border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-normal">
              👶 Luyện code thiếu nhi
            </Badge>
          ) : null}
          <Badge variant="outline" className="font-normal">
            {t(`difficulty.${problem.difficulty}`)}
          </Badge>
          <JudgeKindBadge kind={problem.judgeKind} />
          <Badge variant="secondary" className="font-normal">
            {t(`userStatus.${problem.userStatus}`)}
          </Badge>
          {problem.hintsUsed.length > 0 ? (
            <Badge variant="outline" className="font-normal">
              {t('hintsOpened', { count: problem.hintsUsed.length })}
            </Badge>
          ) : null}
          {problem.solutionViewed ? (
            <Badge variant="outline" className="border-warning/50 bg-warning/15 font-normal text-warning-foreground">
              {t('solutionViewed')}
            </Badge>
          ) : null}
        </div>
        <CardTitle className="text-base">{t('title')}</CardTitle>
      </CardHeader>

      <CardContent className="pt-0">
        <Tabs defaultValue="statement">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="statement">{t('tabs.statement')}</TabsTrigger>
            <TabsTrigger value="hints">{t('tabs.hints')}</TabsTrigger>
            <TabsTrigger value="submissions">{t('tabs.submissions')}</TabsTrigger>
            <TabsTrigger value="discussion">{t('tabs.discussion')}</TabsTrigger>
          </TabsList>

          <TabsContent value="statement" className="space-y-4 pt-3">
            <MarkdownContent content={problem.statement} />

            {/* CUR-11: function signature for function-style problems */}
            {(problem as any)?.style === 'function' && (problem as any)?.functionName ? (
              <section className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-1">
                <h2 className="text-sm font-semibold text-primary">📝 Hàm cần viết</h2>
                <pre className="font-mono text-sm text-foreground">
                  def {(problem as any).functionName}({((problem as any).params ?? []).map((p: any) => `${p.name}: ${p.type}`).join(', ')}) → {(problem as any).returnType ?? '?'}
                </pre>
              </section>
            ) : null}

            {topicTags.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {topicTags.map((tag: string) => (
                  <Badge key={tag} variant="secondary" className="text-xs font-normal">
                    #{tag}
                  </Badge>
                ))}
              </div>
            ) : null}

            {(problem as any)?.style === 'function' ? (
              <section className="space-y-1">
                <h2 className="text-sm font-semibold">Tham số</h2>
                <div className="text-sm text-muted-foreground space-y-0.5">
                  {((problem as any).params ?? []).map((p: any, i: number) => (
                    <p key={i}><code className="rounded bg-muted px-1 font-mono text-xs">{p.name}</code> ({p.type})</p>
                  ))}
                </div>
                <h2 className="text-sm font-semibold mt-2">Giá trị trả về</h2>
                <p className="text-sm text-muted-foreground">{(problem as any).returnType ?? '?'}</p>
              </section>
            ) : (
              <>
                <section className="space-y-1">
                  <h2 className="text-sm font-semibold">{t('inputFormat')}</h2>
                  <p className="text-sm text-muted-foreground">{problem.inputFormat}</p>
                </section>
                <section className="space-y-1">
                  <h2 className="text-sm font-semibold">{t('outputFormat')}</h2>
                  <p className="text-sm text-muted-foreground">{problem.outputFormat}</p>
                </section>
              </>
            )}
            <section className="space-y-1">
              <h2 className="text-sm font-semibold">{t('constraints')}</h2>
              <p className="text-sm text-muted-foreground">{problem.constraints}</p>
            </section>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span>⏱️ Giới hạn thời gian: {timeLimitMs} ms</span>
              <span>💾 Giới hạn bộ nhớ: {memoryLimitMb} MB</span>
            </div>

            {problem.examples.length > 0 ? (
              <section className="space-y-2">
                <h2 className="text-sm font-semibold">{t('examples')}</h2>
                <div className="space-y-2">
                  {problem.examples.map((example, index) => (
                    <div key={index} className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {t('example', { index: index + 1 })}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1">
                          <p className="text-xs text-muted-foreground">{t('exampleInput')}</p>
                          <pre className="overflow-x-auto rounded-md border border-border bg-background p-2 font-mono text-xs">
                            {example.input}
                          </pre>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs text-muted-foreground">{t('exampleOutput')}</p>
                          <pre className="overflow-x-auto rounded-md border border-border bg-background p-2 font-mono text-xs">
                            {example.output}
                          </pre>
                        </div>
                      </div>
                      {example.explanation ? <p className="text-xs text-muted-foreground">{example.explanation}</p> : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {problem.testCases.length > 0 ? (
              <section className="space-y-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Target className="size-4 text-primary" aria-hidden="true" />
                  {t('publicTests', { count: problem.testCases.length })}
                </h2>
                <p className="text-xs text-muted-foreground">{t('hiddenTestsNote')}</p>
                <TestResultTable
                  results={problem.testCases.map((testCase, index) => ({
                    testCaseId: testCase.id,
                    index,
                    isHidden: false,
                    status: 'skipped' as const,
                    input: testCase.input,
                    expectedOutput: testCase.expectedOutput,
                    actualOutput: null,
                    stderr: null,
                    executionMs: testCase.timeLimitMs,
                    memoryKb: testCase.memoryLimitMb * 1024,
                    weight: testCase.weight,
                    earnedWeight: 0,
                    explanation: testCase.explanation,
                  }))}
                />
              </section>
            ) : null}

            <section className="space-y-1 rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
              <p>{t('judgeNote.' + problem.judgeKind)}</p>
            </section>
          </TabsContent>

          <TabsContent value="hints" className="pt-3">
            <HintPanel
              problem={problem}
              language={language}
              unlockingLevel={unlockingLevel}
              onUnlock={onUnlock}
              solution={solution}
              solutionLoading={solutionLoading}
            />
          </TabsContent>

          <TabsContent value="submissions" className="pt-3">
            <SubmissionHistory submissions={submissions} />
          </TabsContent>

          <TabsContent value="discussion" className="pt-3">
            <EmptyState
              icon={<MessagesSquare className="size-6" />}
              title={t('discussion.title')}
              description={t('discussion.description')}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

