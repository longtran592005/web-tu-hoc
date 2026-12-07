'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { ArrowLeft, BookOpen, CheckCircle2, Clock, Flame, Layers, Settings2, Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/hooks/use-auth';
import { http } from '@/services/http-client';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

interface StudentDetailResponse {
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    email: string | null;
    className: string;
    cohort: string;
    major: string;
    status: string;
    xp: number;
    level: number;
    levelName: string;
    streakDays: number;
  };
  tracks: {
    trackId: string;
    code: string;
    title: string;
    status: string;
    completedItems: number;
    totalItems: number;
    progressPercent: number;
    skippedModules: string[];
  }[];
  overrides: {
    id: string;
    trackId: string;
    moduleCode: string;
    action: string;
    reason: string | null;
    createdAt: string;
  }[];
  studyStats: {
    totalMinutes7d: number;
    totalMinutes30d: number;
    flashcardsReviewed7d: number;
    quizCountRecent: number;
    quizAvgScore: number;
    codeAccepted30d: number;
  };
  placementAttempts: {
    id: string;
    testId: string;
    status: string;
    startedAt: string;
    completedAt: string | null;
  }[];
  recentSubmissions: {
    type: string;
    id: string;
    title: string;
    scorePercent?: number;
    status?: string;
    at: string;
  }[];
}

export function TeacherStudentDetailView({ studentId }: { studentId: string }) {
  const t = useTranslations('teacher.studentDetail');
  const { user, initialized } = useAuth();
  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  const query = useQuery({
    queryKey: ['teacher', 'student-detail', studentId],
    queryFn: () => http.get<StudentDetailResponse>(`/teacher/students/${studentId}`),
    enabled: Boolean(user && isTeacherOrAdmin && studentId),
  });

  if (initialized && user && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  if (query.isLoading) {
    return <div className="py-12 text-center text-sm text-muted-foreground">{t('loading')}</div>;
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="gap-1">
          <Link href="/teacher/students">
            <ArrowLeft className="size-4" /> {t('backToList')}
          </Link>
        </Button>
        <ErrorState
          title={t('errorTitle')}
          description={t('errorDesc')}
          onRetry={() => query.refetch()}
        />
      </div>
    );
  }

  const { student, tracks, overrides, studyStats, placementAttempts, recentSubmissions } = query.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1">
          <Link href="/teacher/students">
            <ArrowLeft className="size-4" /> {t('studentList')}
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="gap-2">
          <Link href="/teacher/fields">
            <Settings2 className="size-4" /> {t('adjustRoadmap')}
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${student.fullName} (${student.studentCode})`}
        description={t('subtitle', {
          className: student.className || '—',
          cohort: student.cohort || '—',
          email: student.email || t('noEmail'),
        })}
        eyebrow={t('eyebrow')}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5"><Trophy className="size-4 text-amber-500" /> {t('xpCard')}</CardDescription>
            <CardTitle className="text-2xl">{student.xp} XP</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {t('levelDesc', { level: student.level, levelName: student.levelName })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5"><Clock className="size-4 text-blue-500" /> {t('timeCard')}</CardDescription>
            <CardTitle className="text-2xl">{t('minutesValue', { minutes: studyStats.totalMinutes7d })}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {t('timeSub', { minutes30: studyStats.totalMinutes30d })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5"><Layers className="size-4 text-emerald-500" /> {t('quizCard')}</CardDescription>
            <CardTitle className="text-2xl">{studyStats.quizAvgScore}%</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {t('quizSub', { quizCount: studyStats.quizCountRecent, flashcards: studyStats.flashcardsReviewed7d })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5"><Flame className="size-4 text-orange-500" /> {t('streakCard')}</CardDescription>
            <CardTitle className="text-2xl">{t('daysValue', { days: student.streakDays })}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {t('codeSub', { count: studyStats.codeAccepted30d })}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="size-4 text-primary" /> {t('roadmapTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {tracks.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noTracks')}</p>
          ) : (
            tracks.map((tr) => (
              <div key={tr.trackId} className="space-y-1.5 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">
                    <Badge variant="outline" className="mr-2">{tr.code}</Badge>
                    {tr.title}
                  </div>
                  <span className="text-sm font-semibold">{tr.progressPercent}% ({tr.completedItems}/{tr.totalItems})</span>
                </div>
                <Progress value={tr.progressPercent} />
                {tr.skippedModules.length > 0 && (
                  <p className="text-xs text-muted-foreground">{t('skippedModules', { modules: tr.skippedModules.join(', ') })}</p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('submissionsTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {recentSubmissions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('noSubmissions')}</p>
            ) : (
              recentSubmissions.map((s) => (
                <div key={`${s.type}-${s.id}`} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>{s.title}</span>
                  </div>
                  <Badge variant="secondary">
                    {s.scorePercent !== undefined ? `${s.scorePercent}%` : s.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('placementTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {placementAttempts.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <span>{p.testId}</span>
                <Badge variant="outline">{p.status}</Badge>
              </div>
            ))}
            {overrides.map((o) => (
              <div key={o.id} className="rounded-md border px-3 py-2 text-xs">
                <span className="font-semibold">{o.action.toUpperCase()}</span> · {o.moduleCode} ({o.trackId})
                {o.reason && <p className="mt-1 text-muted-foreground">{o.reason}</p>}
              </div>
            ))}
            {placementAttempts.length === 0 && overrides.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('noPlacementOrOverrides')}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
