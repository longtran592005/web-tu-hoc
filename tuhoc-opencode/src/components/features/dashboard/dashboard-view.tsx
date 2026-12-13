'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { useAuth } from '@/hooks/use-auth';
import { curriculumService } from '@/services/curriculum.service';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { dashboardService, gamificationService } from '@/services';
import { ErrorState } from '@/components/common/error-state';
import { DashboardSkeleton } from '@/components/common/skeletons';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { BookOpen, TrendingDown, Clock, ArrowRight, Info, Plus } from 'lucide-react';
import { ActivityHeatmapCard } from './activity-heatmap';
import { AiSuggestionsCard } from './ai-suggestions';
import { NextBestActionsCard } from './next-best-actions-card';
import { CodePracticeCard } from './code-practice-card';
import { ContinueLearningCard } from './continue-learning';
import { CourseProgressCard } from './course-progress';
import { DashboardHero } from './dashboard-hero';
import { DeadlinesCard } from './deadlines-card';
import { DueFlashcardsCard } from './due-flashcards';
import { KnowledgeGapCard } from './knowledge-gap-card';
import { QuestsCard } from './quests-card';
import { RoadmapProgressCard } from './roadmap-progress';
import { StatsOverview } from './stats-overview';
import { TodayGoalsCard } from './today-goals';

/** Recharts nạp theo cơ chế trì hoãn sau khi dashboard đã sẵn sàng để không chặn JS đầu. */
const LazyStudyTimeChart = dynamic(() => import('./study-time-chart').then((module) => module.StudyTimeChart), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-xl bg-muted" />,
});

function StudyTimeChart(props: { daily: any; targetMinutesPerDay: number }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Trì hoãn nạp Recharts 600ms sau khi render ban đầu hoàn tất
    const timer = setTimeout(() => setReady(true), 600);
    return () => clearTimeout(timer);
  }, []);

  if (!ready) {
    return <div className="h-72 animate-pulse rounded-xl bg-muted" />;
  }
  return <LazyStudyTimeChart {...props} />;
}

/**
 * Trang tổng quan của sinh viên (mục 6.1).
 *
 * Tất cả dữ liệu đến từ `dashboardService.getSummary()` — backend tổng hợp sẵn
 * nên trang chỉ cần một truy vấn. Phần thưởng (huy hiệu/thứ hạng) dùng chung
 * cache với chip XP trên topbar.
 */
export function DashboardView() {
  const t = useTranslations('dashboard');
  const router = useRouter();
  const { user } = useAuth();

  const curriculumQuery = useQuery({
    queryKey: ['curriculum', 'overall-progress'],
    queryFn: () => curriculumService.getMyOverallProgress(),
    enabled: user?.role === 'student',
    staleTime: QUERY_STALE_TIME.short,
  });

  useEffect(() => {
    if (user?.role === 'student' && curriculumQuery.data && !curriculumQuery.data.hasActiveRoadmap) {
      router.replace('/onboarding');
    }
  }, [user?.role, curriculumQuery.data, router]);

  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => dashboardService.getSummary(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const rewardsQuery = useQuery({
    queryKey: ['gamification', 'rewards'],
    queryFn: () => gamificationService.getRewards(),
    staleTime: QUERY_STALE_TIME.medium,
  });

  if (summaryQuery.isLoading) {
    return (
      <div className="p-1">
        <span className="sr-only">{t('skeleton.loading')}</span>
        <DashboardSkeleton />
      </div>
    );
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return <ErrorState error={summaryQuery.error} onRetry={() => void summaryQuery.refetch()} />;
  }

  const data = summaryQuery.data;
  const badges = rewardsQuery.data?.badgeCollection
    ? {
        earned: rewardsQuery.data.badgeCollection.totalEarned ?? 0,
        total: rewardsQuery.data.badgeCollection.totalBadges ?? 0,
      }
    : { earned: 0, total: 0 };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('hero.title')}
        actions={
          data.recentAchievement ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-violet/30 bg-violet/10 px-3 py-1.5 text-xs font-medium text-violet">
              🏅 {data.recentAchievement.badgeName}
            </span>
          ) : undefined
        }
      />

      <NextBestActionsCard />

      {curriculumQuery.data?.tracks && curriculumQuery.data.tracks.length > 0 && (
        <div className="space-y-3">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-700 dark:text-amber-400 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" />
              <span>Nội dung mẫu do AI soạn theo chương trình chuẩn, chưa được giảng viên duyệt</span>
            </div>
            <Badge variant="outline" className="text-amber-600 dark:text-amber-300 border-amber-500/40">
              12 Lĩnh vực chuẩn
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {curriculumQuery.data.tracks.map((trk) => (
              <Card key={trk.enrollmentId} className="border-primary/30 bg-card hover:border-primary/60 transition-all">
                <CardContent className="p-4 flex flex-col justify-between h-full space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge variant="outline" className="font-mono text-xs">{trk.trackCode}</Badge>
                      <h3 className="font-bold text-base mt-1 text-foreground">{trk.trackTitle}</h3>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {trk.weeklyHours}h / tuần
                        </span>
                        {trk.savedWeeks > 0 && (
                          <span className="flex items-center gap-1 text-emerald-600 font-medium">
                            <TrendingDown className="h-3.5 w-3.5" /> Rút ngắn {trk.savedWeeks} tuần
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t text-xs">
                    <span className="text-muted-foreground">Đã học {trk.completedItems} mục</span>
                    <Button 
                      size="sm" 
                      onClick={() => router.push(`/roadmap?enrollmentId=${trk.enrollmentId}`)} 
                      className="gap-1.5 h-8 text-xs font-semibold"
                    >
                      Vào học lộ trình <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <DashboardHero greeting={data.greeting} progress={data.progress} streak={data.streak} />

      <StatsOverview
        studyStats={data.studyStats}
        progress={data.progress}
        streak={data.streak}
        badges={badges}
        leaderboard={rewardsQuery.data?.leaderboard}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <StudyTimeChart daily={data.weeklyStats} targetMinutesPerDay={data.studyStats.targetMinutesPerDay} />
        </div>
        <TodayGoalsCard goals={data.todayGoals} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ContinueLearningCard items={data.continueLearning} loading={summaryQuery.isFetching} />
        </div>
        <RoadmapProgressCard roadmap={data.roadmap} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ActivityHeatmapCard heatmap={data.heatmap} />
        </div>
        <DueFlashcardsCard summary={data.dueFlashcards} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CourseProgressCard items={data.courseProgress} />
        </div>
        <KnowledgeGapCard />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <AiSuggestionsCard suggestions={data.aiSuggestions} savingTip={data.aiSavingTip} />
        </div>
        <QuestsCard questBoard={data.questBoard} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DeadlinesCard deadlines={data.deadlines} />
        </div>
        <CodePracticeCard />
      </div>
    </div>
  );
}
