'use client';

import dynamic from 'next/dynamic';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { BookOpenCheck, Compass, Target, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { http } from '@/services/http-client';
import { roadmapService } from '@/services';import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { PlacementResult } from '@/types';

/** Nạp động Recharts: biểu đồ radar không nằm trong gói JavaScript ban đầu */
const RadarScoreChart = dynamic(() => import('@/components/common/radar-score-chart').then((mod) => mod.RadarScoreChart), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-xl bg-muted" />,
});

const LEVEL_STYLES: Record<PlacementResult['level'], string> = {
  basic: 'border-destructive/50 text-destructive',
  intermediate: 'border-warning/50 text-warning-foreground',
  good: 'border-info/50 text-info',
  advanced: 'border-success/50 text-success',
};

/**
 * Khung kết quả **kiểm tra đầu vào** dùng chung cho trang danh sách và trang làm bài.
 *
 * Gồm: điểm tổng, mức năng lực, biểu đồ radar theo chủ đề (kèm bảng dữ liệu thay
 * thế cho trình đọc màn hình), danh sách điểm yếu kèm tài liệu nên học, và nút
 * **"Tạo lộ trình từ kết quả này"** (sinh lộ trình bằng luật, miễn phí).
 */
export function PlacementResultPanel({
  result,
  onRoadmapCreated,
  compact = false,
}: {
  result: PlacementResult;
  onRoadmapCreated?: (pathId: string) => void;
  compact?: boolean;
}) {
  const t = useTranslations('placement.result');
  const router = useRouter();

  const roadmapMutation = useMutation({
    mutationFn: () =>
      roadmapService.createFromPlacement({
        testId: result.testId,
        weeklyMinutes: result.recommendedWeeklyMinutes,
      }),
    onSuccess: (path) => {
      toast.success(t('roadmapCreated', { title: path.title }));
      onRoadmapCreated?.(path.id);
      router.push('/roadmap');
    },
    onError: () => toast.error(t('roadmapFailed')),
  });

  const trackDecision = (
    result as PlacementResult & {
      trackDecision?: {
        firstModuleCode?: string | null;
        skipModules?: string[];
        shortenModules?: string[];
        moduleDecisions?: Array<{
          moduleCode: string;
          moduleTitle: string;
          percentage: number;
          action: string;
          reason: string;
        }>;
      };
    }
  ).trackDecision;

  const trackCodeFromTest = result.testId?.startsWith('pt_')
    ? result.testId.replace(/^pt_/, '').toUpperCase()
    : null;

  const acceptDecisionMutation = useMutation({
    mutationFn: async () => {
      if (trackCodeFromTest && trackDecision) {
        return http.post('/curriculum/placement/accept', {
          trackCode: trackCodeFromTest,
          skipModules: trackDecision.skipModules ?? [],
          shortenModules: trackDecision.shortenModules ?? [],
        });
      }
      return roadmapService.createFromPlacement({
        testId: result.testId,
        weeklyMinutes: result.recommendedWeeklyMinutes,
      });
    },
    onSuccess: () => {
      toast.success('Đã chấp nhận lộ trình theo kết quả kiểm tra đầu vào.');
      router.push('/roadmap');
    },
    onError: () => toast.error(t('roadmapFailed')),
  });

  const radarData = result.topicScores.map((topic) => ({ topic: topic.topic, percentage: topic.percentage }));

  return (
    <div className="space-y-4">
      {trackDecision ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Quyết định lộ trình đề xuất</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="font-medium">
              Bạn nên bắt đầu từ: <Badge>{trackDecision.firstModuleCode ?? 'Học phần đầu tiên'}</Badge>
            </p>
            <p className="text-xs text-muted-foreground">
              Có thể bỏ qua:{' '}
              {trackDecision.skipModules && trackDecision.skipModules.length > 0
                ? trackDecision.skipModules.join(', ')
                : 'Chưa có học phần đủ điều kiện bỏ qua'}
            </p>
            {trackDecision.shortenModules && trackDecision.shortenModules.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Ôn nhanh: {trackDecision.shortenModules.join(', ')}
              </p>
            ) : null}
            {trackDecision.moduleDecisions && trackDecision.moduleDecisions.length > 0 ? (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {trackDecision.moduleDecisions.map((md) => (
                  <li key={md.moduleCode}>
                    <span className="font-medium text-foreground">{md.moduleCode}</span> ({md.percentage}% —{' '}
                    {md.action === 'skip' ? 'Bỏ qua' : md.action === 'shorten' ? 'Ôn nhanh' : 'Học đầy đủ'}):{' '}
                    {md.reason}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                size="sm"
                disabled={acceptDecisionMutation.isPending}
                onClick={() => acceptDecisionMutation.mutate()}
              >
                Chấp nhận lộ trình
              </Button>
              <Button size="sm" variant="outline" onClick={() => router.push('/roadmap')}>
                Tự điều chỉnh
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="sm:col-span-1">
          <CardContent className="space-y-2 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('totalScore')}</p>
            <p className="text-3xl font-semibold tabular-nums">{Math.round(result.percentage)}%</p>
            <p className="text-xs text-muted-foreground">
              {t('scoreDetail', { score: result.score, max: result.maxScore })}
            </p>
            <Badge variant="outline" className={cn('font-normal', LEVEL_STYLES[result.level])}>
              {t(`level.${result.level}`)}
            </Badge>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2">
          <CardContent className="space-y-3 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('planTitle')}</p>
            <p className="flex items-center gap-1.5 text-sm">
              <TrendingUp className="size-4 text-primary" aria-hidden="true" />
              {t('estimated', { minutes: result.estimatedTotalMinutes })}
            </p>
            <p className="flex items-center gap-1.5 text-sm">
              <Compass className="size-4 text-primary" aria-hidden="true" />
              {t('weekly', { minutes: result.recommendedWeeklyMinutes })}
            </p>
            <Button
              className="gap-1.5"
              disabled={roadmapMutation.isPending}
              onClick={() => roadmapMutation.mutate()}
            >
              <Target className="size-4" aria-hidden="true" />
              {t('createRoadmap')}
            </Button>
            <p className="text-[11px] text-muted-foreground">{t('roadmapFreeHint')}</p>
          </CardContent>
        </Card>
      </div>

      {!compact ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t('radarTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <RadarScoreChart
                data={radarData}
                ariaLabel={t('radarAria')}
                tableCaption={t('radarTableCaption', { course: result.courseName })}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t('topicsTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('strongTopics')}</p>
                {result.strongTopics.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('noStrong')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {result.strongTopics.map((topic) => (
                      <Badge key={topic} variant="outline" className="border-success/50 font-normal text-success">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {result.topicScores.map((topic) => (
                <div key={topic.topic} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span>{topic.topic}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {t('topicDetail', { correct: topic.correct, total: topic.total, percentage: topic.percentage })}
                    </span>
                  </div>
                  <Progress
                    value={topic.percentage}
                    aria-label={t('topicAria', { topic: topic.topic, percentage: topic.percentage })}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('weaknessesTitle', { count: result.weaknesses.length })}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {result.weaknesses.length === 0 ? (
            <p className="text-sm text-success">{t('noWeaknesses')}</p>
          ) : (
            result.weaknesses.map((weakness) => (
              <div key={weakness.topic} className="space-y-2 rounded-xl border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{weakness.topic}</p>
                  <Badge variant="outline" className="border-destructive/50 font-normal text-destructive">
                    {t('weakPercent', { percentage: Math.round(weakness.percentage) })}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{weakness.reason}</p>
                {weakness.suggestedDocuments.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {weakness.suggestedDocuments.map((document) => (
                      <button
                        key={document.id}
                        type="button"
                        onClick={() => router.push(`/documents/${document.id}`)}
                        className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-colors hover:bg-accent/40"
                      >
                        <BookOpenCheck className="size-3.5 text-primary" aria-hidden="true" />
                        {document.title}
                        <span className="text-muted-foreground">· {t('minutes', { minutes: document.minutes })}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}

          <div className="flex flex-wrap gap-2 border-t pt-3">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => router.push('/knowledge-graph?onlyGaps=1')}
            >
              <Target className="size-3.5" aria-hidden="true" />
              {t('openGaps')}
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => router.push('/quiz')}>
              {t('practiceWeak')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
