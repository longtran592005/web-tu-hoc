'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import {
  AlertTriangle,
  BadgeCheck,
  BookOpenCheck,
  BriefcaseBusiness,
  ChevronDown,
  Compass,
  Info,
  Route,
  Sparkles,
  Target,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { careerService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import { CareerSurveyWizard } from './career-survey-wizard';
import type { CareerMatch, CareerTrackId } from '@/types';

/** Nạp động Recharts: biểu đồ mức phù hợp không nằm trong gói JavaScript ban đầu */
const CareerFitChart = dynamic(
  () => import('./career-fit-chart').then((mod) => mod.CareerFitChart),
  { ssr: false, loading: () => <div className="h-80 w-full animate-pulse rounded-xl bg-muted" /> },
);

const GAP_STYLES: Record<CareerMatch['missingSkills'][number]['gapLevel'], string> = {
  low: 'border-info/50 text-info',
  medium: 'border-warning/50 text-warning-foreground',
  high: 'border-destructive/50 text-destructive',
};

const CONFIDENCE_STYLES: Record<'high' | 'medium' | 'low', string> = {
  high: 'border-success/50 text-success',
  medium: 'border-info/50 text-info',
  low: 'border-warning/50 text-warning-foreground',
};

/**
 * Trang **cố vấn nghề nghiệp** (mốc 4, mục 6).
 *
 * Điểm phù hợp kết hợp **sở thích** (khảo sát) với **năng lực thật** (mức thành thạo
 * các khái niệm then chốt) — tính hoàn toàn bằng luật ở `lib/career.ts`, miễn phí và
 * không gọi AI. Giao diện ghi rõ đây chỉ là **gợi ý tham khảo**.
 */
export function CareerView() {
  const t = useTranslations('career');
  const router = useRouter();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState('survey');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [detailTrackId, setDetailTrackId] = useState<CareerTrackId | null>(null);

  const surveyQuery = useQuery({
    queryKey: ['career', 'survey'],
    queryFn: () => careerService.getSurvey(),
    staleTime: QUERY_STALE_TIME.short,
  });
  const questionsQuery = useQuery({
    queryKey: ['career', 'questions'],
    queryFn: () => careerService.getSurveyQuestions(),
    staleTime: QUERY_STALE_TIME.long,
  });
  const matchesQuery = useQuery({
    queryKey: ['career', 'matches'],
    queryFn: () => careerService.getMatches(),
    staleTime: QUERY_STALE_TIME.short,
  });
  const detailQuery = useQuery({
    queryKey: ['career', 'track', detailTrackId],
    queryFn: () => careerService.getTrackDetail(detailTrackId as CareerTrackId),
    enabled: Boolean(detailTrackId),
    staleTime: QUERY_STALE_TIME.short,
  });

  const roadmapMutation = useMutation({
    mutationFn: (trackId: CareerTrackId) => careerService.createRoadmapForTrack({ trackId }),
    onSuccess: (path) => {
      toast.success(t('roadmapCreated', { title: path.title }));
      void queryClient.invalidateQueries({ queryKey: ['roadmap'] });
      router.push('/roadmap');
    },
    onError: () => toast.error(t('roadmapFailed')),
  });

  const bundle = matchesQuery.data;
  const matches = useMemo(
    () => [...(bundle?.matches ?? [])].sort((a, b) => b.fitScore - a.fitScore),
    [bundle],
  );
  const survey = surveyQuery.data ?? null;
  const completed = survey?.status === 'completed';

  const chartData = matches.slice(0, 8).map((match) => ({
    trackId: match.trackId,
    name: match.track?.name ?? match.trackId,
    fitScore: Math.round(match.fitScore ?? 0),
    interestScore: Math.round(match.interestScore ?? 0),
    masteryScore: Math.round(match.masteryScore ?? 0),
    colorHex: match.track?.colorHex ?? '#2563eb',
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Badge variant="outline" className="gap-1 font-normal text-success">
            <Sparkles className="size-3" aria-hidden="true" />
            {t('freeBadge')}
          </Badge>
        }
      />

      <div className="flex items-start gap-2 rounded-xl border border-info/40 bg-info/10 p-3 text-xs text-info">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>{t('disclaimer')}</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="survey">{t('tabs.survey')}</TabsTrigger>
          <TabsTrigger value="result">{t('tabs.result')}</TabsTrigger>
        </TabsList>

        {/* -------------------------------- KHẢO SÁT -------------------------------- */}
        <TabsContent value="survey" className="space-y-4 pt-3">
          {surveyQuery.isPending || questionsQuery.isPending ? (
            <ListSkeleton rows={4} />
          ) : (
            <>
              {completed ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/40 bg-success/10 p-3 text-xs text-success">
                  <span className="flex items-center gap-1.5">
                    <BadgeCheck className="size-4" aria-hidden="true" />
                    {t('survey.completedAt', { date: survey?.completedAt?.slice(0, 10) ?? '' })}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setTab('result')}>
                    {t('survey.viewResult')}
                  </Button>
                </div>
              ) : null}

              <CareerSurveyWizard
                survey={survey}
                questions={questionsQuery.data ?? []}
                onSubmitted={() => setTab('result')}
              />
            </>
          )}
        </TabsContent>

        {/* -------------------------------- KẾT QUẢ -------------------------------- */}
        <TabsContent value="result" className="space-y-4 pt-3">
          {matchesQuery.isPending ? (
            <ListSkeleton rows={5} />
          ) : matches.length === 0 ? (
            <EmptyState
              icon={<Compass className="size-6" />}
              title={t('emptyTitle')}
              description={t('emptyDescription')}
              action={
                <Button size="sm" onClick={() => setTab('survey')}>
                  {t('takeSurvey')}
                </Button>
              }
            />
          ) : (
            <>
              {!completed ? (
                <div className="flex items-start gap-2 rounded-xl border border-warning/50 bg-warning/10 p-3 text-xs text-warning-foreground">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>{t('resultWithoutSurvey')}</p>
                </div>
              ) : null}

              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Target className="size-4 text-primary" aria-hidden="true" />
                      {t('chartTitle')}
                    </CardTitle>
                    {bundle ? (
                      <Badge variant="outline" className={cn('font-normal', CONFIDENCE_STYLES[bundle.confidence] ?? CONFIDENCE_STYLES.medium)}>
                        {t(`confidence.${bundle.confidence ?? 'medium'}`)}
                      </Badge>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent>
                  <CareerFitChart
                    data={chartData}
                    ariaLabel={t('chartAria')}
                    tableCaption={t('chartTableCaption')}
                    labels={{
                      track: t('table.track'),
                      fit: t('table.fit'),
                      interest: t('table.interest'),
                      mastery: t('table.mastery'),
                    }}
                  />
                </CardContent>
              </Card>

              <div className="space-y-3">
                {matches.slice(0, 6).map((match) => {
                  const open = expanded[match.trackId] ?? false;
                  const track = match.track ?? {
                    id: match.trackId,
                    name: match.trackId,
                    description: '',
                    icon: 'briefcase',
                    colorHex: '#2563eb',
                    coreSkills: [],
                    salaryRange: '',
                    demandLevel: 'high' as const,
                    typicalRoles: [],
                  };
                  return (
                    <Card key={match.trackId}>
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <CardTitle className="flex items-center gap-2 text-base">
                              <span
                                className="size-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: track.colorHex }}
                                aria-hidden="true"
                              />
                              {track.name}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">{track.description}</p>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {(track.coreSkills ?? []).map((skill) => (
                                <Badge key={skill} variant="secondary" className="font-normal">
                                  {skill}
                                </Badge>
                              ))}
                              <Badge variant="outline" className="font-normal">
                                {t(`demand.${track.demandLevel ?? 'high'}`)}
                              </Badge>
                            </div>
                          </div>
                          <div className="w-40 shrink-0 space-y-1.5">
                            <p className="text-right text-2xl font-semibold tabular-nums">
                              {Math.round(match.fitScore ?? 0)}%
                            </p>
                            <Progress
                              value={match.fitScore ?? 0}
                              aria-label={t('fitAria', { track: track.name, score: Math.round(match.fitScore ?? 0) })}
                            />
                            <p className="text-right text-[11px] text-muted-foreground">
                              {t('scoreBreakdown', {
                                interest: Math.round(match.interestScore ?? 0),
                                mastery: Math.round(match.masteryScore ?? 0),
                              })}
                            </p>
                          </div>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3">
                        {match.reasons.length > 0 ? (
                          <ul className="space-y-1 text-xs text-muted-foreground">
                            {match.reasons.map((reason) => (
                              <li key={reason}>• {reason}</li>
                            ))}
                          </ul>
                        ) : null}

                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            className="gap-1.5"
                            disabled={roadmapMutation.isPending}
                            onClick={() => roadmapMutation.mutate(match.trackId)}
                          >
                            <Route className="size-3.5" aria-hidden="true" />
                            {t('createRoadmap')}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5"
                            onClick={() => {
                              setDetailTrackId(match.trackId);
                              setExpanded((previous) => ({ ...previous, [match.trackId]: true }));
                            }}
                          >
                            <BookOpenCheck className="size-3.5" aria-hidden="true" />
                            {t('viewDetail')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="gap-1.5"
                            onClick={() =>
                              setExpanded((previous) => ({ ...previous, [match.trackId]: !open }))
                            }
                            aria-expanded={open}
                          >
                            <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden="true" />
                            {t('missingSkillsTitle')}
                          </Button>
                        </div>

                        {open ? (
                          <div className="space-y-3 border-t pt-3">
                            {(match.missingSkills ?? []).length === 0 ? (
                              <p className="text-xs text-success">{t('noMissingSkills')}</p>
                            ) : (
                              <div className="space-y-2">
                                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                  {t('missingSkillsTitle')}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {(match.missingSkills ?? []).map((skill) => {
                                    const skillName = typeof skill === 'string' ? skill : (skill?.skill ?? '');
                                    const gapLevel = (typeof skill === 'object' && skill?.gapLevel) ? skill.gapLevel : 'medium';
                                    return (
                                      <Badge
                                        key={skillName}
                                        variant="outline"
                                        className={cn('font-normal', GAP_STYLES[gapLevel as keyof typeof GAP_STYLES] ?? GAP_STYLES.medium)}
                                      >
                                        {skillName} · {t(`gapLevel.${gapLevel}`)}
                                      </Badge>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {detailQuery.isPending && detailTrackId === match.trackId ? (
                              <div className="space-y-2">
                                <Skeleton className="h-4 w-1/2" />
                                <Skeleton className="h-16 w-full" />
                              </div>
                            ) : detailTrackId === match.trackId && detailQuery.data ? (
                              <div className="space-y-3">
                                <p className="text-xs text-muted-foreground">
                                  {t('studyPlanMinutes', { minutes: detailQuery.data.studyPlanMinutes })}
                                </p>
                                <ul className="space-y-1.5">
                                  {detailQuery.data.requiredConcepts.map((concept) => (
                                    <li
                                      key={concept.conceptId}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-xs"
                                    >
                                      <span className="min-w-0">
                                        <span className="block font-medium">{concept.name}</span>
                                        <span className="block text-muted-foreground">{concept.courseName}</span>
                                      </span>
                                      <span className="flex shrink-0 items-center gap-1.5">
                                        <Badge variant="outline" className="font-normal">
                                          {Math.round(concept.masteryScore)}%
                                        </Badge>
                                        <Badge variant="outline" className="font-normal">
                                          {t('conceptMinutes', { minutes: concept.estimatedMinutes })}
                                        </Badge>
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1.5"
                                  onClick={() => router.push(`/knowledge-graph?concept=${detailQuery.data.requiredConcepts[0]?.conceptId ?? ''}`)}
                                >
                                  <Compass className="size-3.5" aria-hidden="true" />
                                  {t('openGraph')}
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <BriefcaseBusiness className="size-4" aria-hidden="true" />
                    {t('advisorHint')}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => router.push('/advisor?mode=career')}>
                    {t('openAdvisor')}
                  </Button>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
