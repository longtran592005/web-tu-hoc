'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { AlertTriangle, ArrowLeft, FileCode2, ListChecks, Play, RotateCcw, Send, Terminal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { CODE_JUDGE, QUERY_STALE_TIME } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { codeService } from '@/services';
import { useDebouncedEffect } from '@/hooks/use-debounced-effect';
import { useStudyTracker } from '@/hooks/use-study-tracker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StudyStatusBadge } from '@/components/common/study-status-badge';
import { CardSkeleton } from '@/components/common/skeletons';
import { AiExplainPanel } from './ai-explain-panel';
import { CodeEditor } from './code-editor';
import { CodeStatementPanel } from './code-statement-panel';
import { JudgeResultPanel } from './judge-result-panel';
import { useAuth } from '@/hooks/use-auth';
import { CODE_LANGUAGE_LABEL } from '@/services/mock/data/code';
import type { CodeLanguage, HintLevel, JudgeResult } from '@/types';

/** Trạng thái lỗi cho phép mở "AI giải thích lỗi" */
const EXPLAINABLE = ['compile_error', 'runtime_error', 'wrong_answer'] as const;

export interface CodeWorkspaceProps {
  problemId: string;
}

/**
 * Trang **luyện code** `/code/[problemId]` (mốc 5, mục 3).
 *
 * Bố cục hai cột trên máy tính (đề bài | trình soạn mã + kết quả) và **chuyển thành
 * tab** trên điện thoại. Nguyên tắc mốc 5 được giữ nguyên: đúng/sai do test case
 * quyết định; AI chỉ chạy khi bấm "AI giải thích lỗi" và tốn đúng 1 lượt.
 */
export function CodeWorkspaceView({ problemId }: CodeWorkspaceProps) {
  const t = useTranslations('code.workspace');
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [language, setLanguage] = useState<CodeLanguage | null>(null);
  const [code, setCode] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [customInput, setCustomInput] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [runResult, setRunResult] = useState<JudgeResult | null>(null);
  const [submitResult, setSubmitResult] = useState<JudgeResult | null>(null);
  const [executionError, setExecutionError] = useState<{
    message: string;
    action: 'run' | 'submit';
  } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'statement' | 'code'>('statement');
  const codeRef = useRef('');
  const editorGetValueRef = useRef<(() => string) | null>(null);

  const handleCodeChange = useCallback((next: string) => {
    codeRef.current = next;
    setCode(next);
  }, []);

  const problemQuery = useQuery({
    queryKey: ['code', 'problem', problemId],
    queryFn: () => codeService.getProblem(problemId),
    staleTime: QUERY_STALE_TIME.short,
    retry: false,
  });
  const problem = problemQuery.data;

  // CUR-11: detect function-style problem
  const isFunctionStyle = (problem as any)?.style === 'function';
  const fnParams: Array<{ name: string; type: string }> = (problem as any)?.params ?? [];
  const fnName: string = (problem as any)?.functionName ?? 'solve';

  const effectiveLanguage = useMemo<CodeLanguage>(() => {
    if (language) return language;
    const fromQuery = searchParams.get('lang') as CodeLanguage | null;
    if (fromQuery && problem?.languages.includes(fromQuery)) return fromQuery;
    if (problem?.languages && problem.languages.length > 0) return problem.languages[0];
    return 'python';
  }, [language, problem, searchParams]);

  const submissionsQuery = useQuery({
    queryKey: ['code', 'submissions', problemId],
    queryFn: () => codeService.listSubmissions(problemId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const solutionQuery = useQuery({
    queryKey: ['code', 'solution', problemId, effectiveLanguage],
    queryFn: () => codeService.getSolution(problemId, effectiveLanguage),
    enabled: Boolean(problem?.canViewSolution),
    staleTime: QUERY_STALE_TIME.short,
  });

  /* --------------------------- Nạp bản nháp / mã gốc --------------------------- */
  useEffect(() => {
    if (!problem) return;
    let cancelled = false;
    setLoaded(false);
    void codeService
      .getDraft(problem.id, effectiveLanguage)
      .then((draft) => {
        if (cancelled) return;
        const starter = problem.starterCode.find((item) => item.language === effectiveLanguage)?.code ?? '';
        const initial = draft?.code ? draft.code : starter;
        codeRef.current = initial;
        setCode(initial);
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        const starter = problem.starterCode.find((item) => item.language === effectiveLanguage)?.code ?? '';
        codeRef.current = starter;
        setCode(starter);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem?.id, effectiveLanguage]);

  /* ------------------------------- Tự lưu nháp ------------------------------- */
  useDebouncedEffect(
    () => {
      if (!problem || !loaded) return;
      void codeService.saveDraft(problem.id, effectiveLanguage, code).then((draft) => setSavedAt(draft.updatedAt));
    },
    [code, effectiveLanguage, problem?.id, loaded],
    CODE_JUDGE.draftAutosaveMs,
    { enabled: loaded && Boolean(problem) },
  );

  /* ------------------------------ Đếm ngược chờ ------------------------------ */
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => (value <= 1 ? 0 : value - 1)), 1_000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const tracker = useStudyTracker({
    resourceId: problemId,
    resourceTitle: problem?.title ?? '',
    resourceType: 'code',
    courseId: problem?.courseId,
    enabled: Boolean(problem),
  });

  const getExecutionSnapshot = useCallback(() => {
    const liveCode = editorGetValueRef.current ? editorGetValueRef.current() : codeRef.current;
    return {
      problemId: problem?.id ?? problemId,
      language: effectiveLanguage,
      code: liveCode,
      style: (problem as any)?.style ?? 'legacy_stdin',
      functionName: fnName,
      params: fnParams,
    };
  }, [problem, problemId, effectiveLanguage, fnName, fnParams]);

  const runMutation = useMutation({
    mutationFn: () => {
      setExecutionError(null);
      const snap = getExecutionSnapshot();
      // CUR-11: build customArgs from param inputs for function-style
      let customArgs: any[] | undefined;
      if (isFunctionStyle && Object.keys(paramValues).length > 0) {
        customArgs = fnParams.map((p) => {
          const raw = paramValues[p.name] ?? '';
          if (p.type === 'int') return parseInt(raw, 10) || 0;
          if (p.type === 'float') return parseFloat(raw) || 0.0;
          if (p.type.startsWith('list[')) {
            try { return JSON.parse(raw); } catch { return raw.split(',').map(s => s.trim()); }
          }
          return raw; // str
        });
      }
      return codeService.runCode({
        problemId: snap.problemId,
        language: snap.language,
        code: snap.code,
        customInput: (!isFunctionStyle && showCustomInput) ? customInput : undefined,
        customArgs,
      });
    },
    onSuccess: (result) => {
      setSubmitResult(null);
      setRunResult(result);
      setExecutionError(null);
      setMobilePanel('code');
    },
    onError: (error) => {
      const msg = error instanceof Error ? error.message : t('runFailed');
      setExecutionError({ message: msg, action: 'run' });
      toast.error(msg);
      setMobilePanel('code');
    },
  });

  const submitMutation = useMutation({
    mutationFn: () => {
      setExecutionError(null);
      const snap = getExecutionSnapshot();
      return codeService.submitCode({ problemId: snap.problemId, language: snap.language, code: snap.code });
    },
    onSuccess: (data: any) => {
      const result = data?.result ?? data;
      const updated = data?.problem;
      setSubmitResult(result);
      setRunResult(null);
      setExecutionError(null);
      setMobilePanel('code');
      if (updated?.cooldownSeconds) setCooldown(updated.cooldownSeconds);
      void queryClient.invalidateQueries({ queryKey: ['code', 'problem', problemId] });
      void queryClient.invalidateQueries({ queryKey: ['code', 'submissions', problemId] });
      void queryClient.invalidateQueries({ queryKey: ['code', 'summary'] });
      void queryClient.invalidateQueries({ queryKey: ['gamification'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (result?.status === 'accepted') toast.success(t('submitAccepted', { score: result.score ?? 100, max: result.maxScore ?? 100 }));
      else toast.error(t(`submitStatus.${result?.status ?? 'wrong_answer'}`));
    },
    onError: (error) => {
      const msg = error instanceof Error ? error.message : t('submitFailed');
      setExecutionError({ message: msg, action: 'submit' });
      toast.error(msg);
      setMobilePanel('code');
    },
  });

  const unlockMutation = useMutation({
    mutationFn: (level: HintLevel) => codeService.unlockHint(problemId, level),
    onSuccess: (result) => {
      if (!result.allowed) {
        toast.error(t(`hintReason.${result.reason}`));
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['code', 'problem', problemId] });
      void queryClient.invalidateQueries({ queryKey: ['code', 'solution', problemId] });
      toast.success(result.reason === 'ok' && result.hint ? t('hintOpened', { level: result.hint.level }) : t('hintOpenedShort'));
    },
    onError: () => toast.error(t('hintFailed')),
  });

  const handleRestore = useCallback(async () => {
    if (!problem) return;
    const starter = problem.starterCode.find((item) => item.language === effectiveLanguage)?.code ?? '';
    await codeService.clearDraft(problem.id, effectiveLanguage);
    codeRef.current = starter;
    setCode(starter);
    setSavedAt(null);
    toast.success(t('restored'));
  }, [effectiveLanguage, problem, t]);

  /* ---------------------- Phím tắt Ctrl+Enter / Cmd+Enter --------------------- */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          if (!submitMutation.isPending && cooldown <= 0) {
            submitMutation.mutate();
          }
        } else {
          if (!runMutation.isPending) {
            runMutation.mutate();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [runMutation, submitMutation, cooldown]);

  const lastResult = submitResult ?? runResult;
  const errorOutput = useMemo(() => {
    if (!lastResult) return '';
    if (lastResult.compileError) return lastResult.compileError;
    return (lastResult.results ?? [])
      .map((result) => result.stderr ?? '')
      .filter((text) => text.trim().length > 0)
      .join('\n');
  }, [lastResult]);
  const canExplain = Boolean(
    lastResult && (EXPLAINABLE as readonly string[]).includes(lastResult.status) && errorOutput.trim().length > 0,
  );

  const fromQuery = searchParams.get('from');

  if (problemQuery.isPending) {
    return (
      <div className="space-y-4">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={8} />
      </div>
    );
  }

  if (problemQuery.isError || !problem) {
    return <ErrorState error={problemQuery.error} onRetry={() => void problemQuery.refetch()} />;
  }

  const showStatement = mobilePanel === 'statement';
  const showCode = mobilePanel === 'code';

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ms-2" onClick={() => router.push('/code')}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('back')}
      </Button>

      <PageHeader
        title={problem.title}
        eyebrow={`${problem.courseShortName}${problem.chapterTitle ? ` · ${problem.chapterTitle}` : ''}`}
        description={t('description', { topic: problem.topic, minutes: problem.estimatedMinutes })}
        actions={
          <>
            <StudyStatusBadge reason={tracker.pauseReason} />
            <Badge variant="secondary" className="hidden font-normal sm:inline-flex">
              {t('todayTime', { minutes: tracker.todayMinutes })}
            </Badge>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
        <div className={cn('space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto', !showStatement && 'hidden lg:block')}>
          <CodeStatementPanel
            problem={problem}
            language={effectiveLanguage}
            submissions={submissionsQuery.data ?? []}
            unlockingLevel={unlockMutation.isPending ? (unlockMutation.variables ?? null) : null}
            onUnlock={(level) => unlockMutation.mutate(level)}
            solution={solutionQuery.data}
            solutionLoading={solutionQuery.isFetching}
          />
        </div>

        <div className={cn('space-y-4', !showCode && 'hidden lg:block')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 lg:hidden">
              <Button size="sm" variant={showStatement ? 'default' : 'outline'} onClick={() => setMobilePanel('statement')}>
                {t('mobile.statement')}
              </Button>
              <Button size="sm" variant={showCode ? 'default' : 'outline'} onClick={() => setMobilePanel('code')}>
                {t('mobile.code')}
              </Button>
            </div>
            <div className="hidden items-center gap-2 lg:flex" />
            <div className="flex flex-wrap items-center gap-2">
              <Select value={effectiveLanguage} onValueChange={(value) => setLanguage(value as CodeLanguage)}>
                <SelectTrigger className="w-36" aria-label={t('language')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {problem.languages.map((item) => (
                    <SelectItem key={item} value={item}>
                      {CODE_LANGUAGE_LABEL[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={() => setRestoreOpen(true)}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t('restore')}
              </Button>
            </div>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <FileCode2 className="size-4 text-primary" aria-hidden="true" />
                {t('editorTitle', { language: CODE_LANGUAGE_LABEL[effectiveLanguage] })}
              </CardTitle>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {savedAt ? t('draftSaved', { time: formatDateTime(savedAt) }) : t('draftIdle')}
              </p>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <CodeEditor
                language={effectiveLanguage}
                value={code}
                onChange={handleCodeChange}
                getValueRef={editorGetValueRef}
                onRun={() => runMutation.mutate()}
                onSubmit={() => {
                  if (cooldown > 0) return;
                  submitMutation.mutate();
                }}
                className="h-[420px]"
              />

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={() => runMutation.mutate()} disabled={runMutation.isPending || !loaded}>
                  <Play className="size-4" aria-hidden="true" />
                  {runMutation.isPending ? t('running') : t('run')}
                </Button>
                <Button onClick={() => submitMutation.mutate()} disabled={submitMutation.isPending || cooldown > 0 || !loaded}>
                  <Send className="size-4" aria-hidden="true" />
                  {cooldown > 0 ? t('cooldown', { seconds: cooldown }) : submitMutation.isPending ? t('submitting') : t('submit')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowCustomInput((value) => !value)} aria-expanded={showCustomInput}>
                  <Terminal className="size-4" aria-hidden="true" />
                  {t('customInput.toggle')}
                </Button>
                <span className="text-xs text-muted-foreground">{t('sizeLimit', { chars: CODE_JUDGE.maxCodeChars, lines: CODE_JUDGE.maxCodeLines })}</span>
              </div>

              {showCustomInput ? (
                <div className="space-y-1">
                  {isFunctionStyle ? (
                    <>
                      <Label>Tham số đầu vào</Label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {fnParams.map((p) => (
                          <div key={p.name} className="space-y-0.5">
                            <label className="text-xs font-medium text-muted-foreground">
                              {p.name}: <span className="text-primary">{p.type}</span>
                            </label>
                            <input
                              type="text"
                              value={paramValues[p.name] ?? ''}
                              onChange={(e) => setParamValues((prev) => ({ ...prev, [p.name]: e.target.value }))}
                              placeholder={p.type.startsWith('list[') ? '[1, 2, 3]' : p.type === 'str' ? '"hello"' : '0'}
                              className="w-full rounded-md border border-input bg-background px-2 py-1.5 font-mono text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">Nhập giá trị cho từng tham số rồi bấm Chạy thử</p>
                    </>
                  ) : (
                    <>
                      <Label htmlFor="code-custom-input">{t('customInput.label')}</Label>
                      <Textarea
                        id="code-custom-input"
                        value={customInput}
                        onChange={(event) => setCustomInput(event.target.value)}
                        rows={3}
                        placeholder={t('customInput.placeholder')}
                        className="font-mono text-xs"
                      />
                      <p className="text-xs text-muted-foreground">{t('customInput.hint')}</p>
                    </>
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>

          {(runMutation.isPending || submitMutation.isPending || runResult || submitResult || executionError) ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  {submitMutation.isPending || submitResult ? (
                    <ListChecks className="size-4 text-primary" aria-hidden="true" />
                  ) : (
                    <Play className="size-4 text-primary" aria-hidden="true" />
                  )}
                  {submitMutation.isPending || submitResult ? t('submitResultTitle') : t('runResultTitle')}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                {runMutation.isPending ? (
                  <JudgeResultPanel result={null} running runningText="Đang chạy thử trên máy chủ sandbox..." />
                ) : submitMutation.isPending ? (
                  <JudgeResultPanel result={null} running runningText="Đang chấm bài trên toàn bộ test case (kể cả test ẩn)..." />
                ) : executionError ? (
                  <div className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="size-5 text-destructive shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-destructive">
                          Lỗi hệ thống ({executionError.action === 'submit' ? 'Nộp bài' : 'Chạy thử'})
                        </p>
                        <p className="text-xs text-muted-foreground">{executionError.message}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-destructive/40 hover:bg-destructive/15 text-destructive"
                      onClick={() => {
                        if (executionError.action === 'submit') submitMutation.mutate();
                        else runMutation.mutate();
                      }}
                    >
                      <RotateCcw className="size-3.5 mr-1" /> Thử lại
                    </Button>
                  </div>
                ) : submitResult ? (
                  <JudgeResultPanel result={submitResult} />
                ) : runResult ? (
                  <JudgeResultPanel result={runResult} />
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {canExplain && lastResult ? (
            <AiExplainPanel
              problem={problem}
              language={effectiveLanguage}
              code={code}
              errorOutput={errorOutput}
              onUsed={() => {
                void queryClient.invalidateQueries({ queryKey: ['code', 'problem', problemId] });
                void queryClient.invalidateQueries({ queryKey: ['ai', 'quota'] });
                if (user) void queryClient.invalidateQueries({ queryKey: ['ai', 'quota', user.id] });
              }}
            />
          ) : null}

          {fromQuery === 'roadmap' ? (
            <p className="text-xs text-muted-foreground">{t('fromRoadmap')}</p>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={restoreOpen}
        onOpenChange={setRestoreOpen}
        title={t('restoreConfirm.title')}
        description={t('restoreConfirm.description')}
        destructive
        confirmLabel={t('restoreConfirm.action')}
        onConfirm={() => {
          setRestoreOpen(false);
          void handleRestore();
        }}
      />
    </div>
  );
}
