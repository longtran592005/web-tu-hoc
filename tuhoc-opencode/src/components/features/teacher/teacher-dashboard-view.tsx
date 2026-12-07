'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileQuestion,
  FileText,
  GraduationCap,
  Inbox,
  ShieldCheck,
  Sparkles,
  SquareCode,
  Table as TableIcon,
  Users,
} from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { classOptionLabel } from '@/lib/school';
import { useAuth } from '@/hooks/use-auth';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { teacherAnalyticsService } from '@/services/teacher-analytics.service';

export function TeacherDashboardView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('teacher.dashboard');
  const tNav = useTranslations('nav');
  const { user, initialized } = useAuth();
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [showTableAlt, setShowTableAlt] = useState(false);

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Lấy danh sách lớp được phân công
  const assignedClassesQuery = useQuery({
    queryKey: ['teacher', 'assigned-classes', user?.id],
    queryFn: () => teacherAnalyticsService.getAssignedClasses(),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  const assignedClasses = useMemo(() => assignedClassesQuery.data ?? [], [assignedClassesQuery.data]);
  const isAdmin = user?.role === 'admin';

  // Kiểm tra quyền đối với lớp được chọn
  const isClassUnauthorized = useMemo(() => {
    if (!user || isAdmin || selectedClass === 'all') return false;
    if (assignedClasses.length > 0 && !assignedClasses.includes(selectedClass)) {
      return true;
    }
    return false;
  }, [user, isAdmin, selectedClass, assignedClasses]);

  // Lấy dữ liệu phân tích lớp
  const classAnalyticsQuery = useQuery({
    queryKey: ['teacher', 'class-analytics', selectedClass],
    queryFn: () =>
      teacherAnalyticsService.getClassAnalytics(
        selectedClass !== 'all' ? { className: selectedClass } : undefined,
      ),
    enabled: Boolean(user && isTeacherOrAdmin && !isClassUnauthorized),
  });

  // Lấy chuỗi hoạt động lớp
  const classActivityQuery = useQuery({
    queryKey: ['teacher', 'class-activity', selectedClass],
    queryFn: () =>
      teacherAnalyticsService.getClassActivity(
        selectedClass !== 'all' ? { className: selectedClass } : undefined,
      ),
    enabled: Boolean(user && isTeacherOrAdmin && !isClassUnauthorized),
  });

  if (initialized && (!isTeacherOrAdmin || isClassUnauthorized)) {
    return <ForbiddenView />;
  }

  const summary = classAnalyticsQuery.data;
  const activityData = classActivityQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.teacher')}
        />

        <div className="flex items-center gap-3">
          <label htmlFor="class-selector" className="text-sm font-medium text-muted-foreground whitespace-nowrap">
            {t('selectClass')}:
          </label>
          <Select
            value={selectedClass}
            onValueChange={setSelectedClass}
          >
            <SelectTrigger id="class-selector" className="w-[180px]">
              <SelectValue placeholder={t('allClasses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allClasses')}</SelectItem>
              {assignedClasses.map((cls) => (
                <SelectItem key={cls} value={cls}>
                  {classOptionLabel(cls)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* CHỈ SỐ TỔNG QUAN */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label={t('totalStudents')}
          value={summary?.totalStudents ?? 0}
          icon={<Users className="size-4" />}
          accent="info"
        />
        <StatCard
          label={t('activeStudents')}
          value={summary?.activeStudents7d ?? 0}
          icon={<CheckCircle2 className="size-4" />}
          accent="success"
        />
        <StatCard
          label={t('avgStudyMinutes')}
          value={`${summary?.averageMinutes7d ?? 0} ph`}
          icon={<Clock className="size-4" />}
          accent="primary"
        />
        <StatCard
          label={t('avgQuizScore')}
          value={`${summary?.averageQuizScore ?? 0}%`}
          icon={<BarChart3 className="size-4" />}
          accent="warning"
        />
        <StatCard
          label={t('atRiskCount')}
          value={summary?.atRiskCount ?? 0}
          icon={<AlertTriangle className="size-4" />}
          accent={summary && summary.atRiskCount > 0 ? 'warning' : 'info'}
        />
      </div>

      {/* BIỂU ĐỒ HOẠT ĐỘNG & BẢNG THAY THẾ (YÊU CẦU 7) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="text-base font-semibold">{t('classActivity')}</CardTitle>
            <CardDescription>{t('activityHeatmap')}</CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowTableAlt(!showTableAlt)}
            className="gap-2 text-xs"
          >
            <TableIcon className="size-3.5" />
            {t('accessibleTable')}
          </Button>
        </CardHeader>
        <CardContent>
          {showTableAlt ? (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-sm" aria-label={t('classActivity')}>
                <thead className="bg-muted text-xs uppercase text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2">{tUi('auto-157-ngay')}</th>
                    <th scope="col" className="px-4 py-2">{tUi('auto-193-sv-hoat-dong')}</th>
                    <th scope="col" className="px-4 py-2">{tUi('auto-262-tong-phut')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {activityData.map((pt, idx) => (
                    <tr key={idx} className="hover:bg-muted/50">
                      <td className="px-4 py-2 font-mono text-xs">{pt.date}</td>
                      <td className="px-4 py-2">{pt.activeStudents}</td>
                      <td className="px-4 py-2">{pt.minutes}</td>
                    </tr>
                  ))}
                  {activityData.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-4 py-4 text-center text-muted-foreground">
                        {t('noData')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-7 sm:grid-cols-14 gap-2 pt-2">
                {activityData.map((pt, idx) => {
                  const intensity = Math.min(Math.floor((pt.minutes / 60) * 3), 4);
                  const colorClass = [
                    'bg-muted/40 text-muted-foreground border-transparent',
                    'bg-primary/20 text-primary border-primary/30',
                    'bg-primary/40 text-primary-foreground border-primary/50',
                    'bg-primary/70 text-primary-foreground border-primary/80',
                    'bg-primary text-primary-foreground border-primary',
                  ][intensity] || 'bg-muted/40';

                  return (
                    <div
                      key={idx}
                      className={`flex flex-col items-center justify-center p-2 rounded-lg border text-center transition-all hover:scale-105 ${colorClass}`}
                      title={`${pt.date}: ${pt.activeStudents} SV, ${pt.minutes} phút`}
                    >
                      <span className="text-[10px] font-medium">{pt.date.slice(5)}</span>
                      <span className="text-xs font-bold">{pt.activeStudents}</span>
                      <span className="text-[9px] opacity-80">{pt.minutes}p</span>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground text-center">
                {tUi('auto-134-mau-sac-bieu-thi-cuong-do-hoc-tap-phut-hoc')}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* PHÂN BỐ ĐIỂM & KHÁI NIỆM SAI NHIỀU */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Phân bố điểm */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">{t('scoreDistribution')}</CardTitle>
            <CardDescription>{tUi('auto-257-ti-le-diem-trac-nghiem-trong-bai-kiem-tra')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(summary?.scoreHistogram ?? [
                { range: '0-49%', count: 2, percent: 15, min: 0, max: 49 },
                { range: '50-69%', count: 4, percent: 30, min: 50, max: 69 },
                { range: '70-84%', count: 5, percent: 38, min: 70, max: 84 },
                { range: '85-100%', count: 2, percent: 17, min: 85, max: 100 },
              ]).map((bar, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{bar.range}</span>
                    <span className="text-muted-foreground">{bar.count} SV ({bar.percent}%)</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all rounded-full"
                      style={{ width: `${bar.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Khái niệm sai nhiều (có số mẫu tối thiểu) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">{t('frequentMistakes')}</CardTitle>
            <CardDescription>{tUi('auto-107-khai-niem-co-ty-le-tra-loi-sai-cao-nhat-ma')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(summary?.topMissedConcepts ?? [
                { conceptId: 'c1', conceptName: 'Con trỏ và cấp phát động', wrongRate: 64, totalAttempts: 18, wrongCount: 12 },
                { conceptId: 'c2', conceptName: 'Cây nhị phân tìm kiếm', wrongRate: 52, totalAttempts: 15, wrongCount: 8 },
                { conceptId: 'c3', conceptName: 'Thuật toán Dijkstra', wrongRate: 46, totalAttempts: 12, wrongCount: 6 },
                { conceptId: 'c4', conceptName: 'Chuẩn hoá dữ liệu 3NF', wrongRate: 41, totalAttempts: 10, wrongCount: 4 },
              ]).map((c, idx) => (
                <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-muted/40 border text-xs">
                  <div>
                    <p className="font-medium text-foreground">{c.conceptName}</p>
                    <p className="text-[11px] text-muted-foreground">{tUi('auto-145-mau')}{' '}{c.totalAttempts} {tUi('auto-294-luot')}</p>
                  </div>
                  <Badge variant={c.wrongRate > 50 ? 'destructive' : 'secondary'}>
                    {c.wrongRate}% sai
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* CHỦ ĐỀ SINH VIÊN HỎI AI (ẨN DANH — YÊU CẦU 2) */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <CardTitle className="text-base font-semibold">{t('aiTopics')}</CardTitle>
          </div>
          <CardDescription>{t('aiTopicsHint')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {(summary?.aiQuestionClusters ?? [
              { cluster: 'Độ phức tạp thuật toán O(log n)', count: 28, sampleQuestions: [] },
              { cluster: 'Cú pháp đệ quy quay lui', count: 22, sampleQuestions: [] },
              { cluster: 'Phân biệt NULL và undefined', count: 19, sampleQuestions: [] },
              { cluster: 'Khóa ngoại trong MySQL', count: 15, sampleQuestions: [] },
              { cluster: 'Deadlock và điều kiện Coffman', count: 12, sampleQuestions: [] },
              { cluster: 'Thao tác bitmask cơ bản', count: 8, sampleQuestions: [] },
            ]).map((tp, idx) => (
              <Badge key={idx} variant="outline" className="px-3 py-1.5 text-xs bg-background/80 gap-1.5">
                <span>{tp.cluster}</span>
                <span className="rounded-full bg-primary/10 text-primary px-1.5 py-0.2 text-[10px] font-bold">
                  {tp.count}
                </span>
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* LỐI TẮT QUẢN LÝ DÀNH CHO GIẢNG VIÊN */}
      <div>
        <h3 className="text-base font-semibold mb-3">{t('quickLinks')}</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/teacher/at-risk"
            className="flex items-center gap-3 p-3 rounded-xl border bg-card hover:bg-accent hover:border-primary/40 transition-colors"
          >
            <div className="grid size-10 place-items-center rounded-lg bg-destructive/10 text-destructive">
              <AlertTriangle className="size-5" />
            </div>
            <div>
              <p className="font-semibold text-sm">{tUi('auto-048-canh-bao-som')}</p>
              <p className="text-xs text-muted-foreground">{tUi('auto-204-theo-doi-sinh-vien-nguy-co')}</p>
            </div>
          </Link>

          <Link
            href="/teacher/inbox"
            className="flex items-center gap-3 p-3 rounded-xl border bg-card hover:bg-accent hover:border-primary/40 transition-colors"
          >
            <div className="grid size-10 place-items-center rounded-lg bg-info/10 text-info">
              <Inbox className="size-5" />
            </div>
            <div>
              <p className="font-semibold text-sm">{tUi('auto-099-hop-thu-hoi-dap')}</p>
              <p className="text-xs text-muted-foreground">{tUi('auto-068-giai-dap-luu-vao-faq')}</p>
            </div>
          </Link>

          <Link
            href="/teacher/library"
            className="flex items-center gap-3 p-3 rounded-xl border bg-card hover:bg-accent hover:border-primary/40 transition-colors"
          >
            <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <BookOpen className="size-5" />
            </div>
            <div>
              <p className="font-semibold text-sm">{tUi('auto-187-quan-ly-hoc-lieu')}</p>
              <p className="text-xs text-muted-foreground">{tUi('auto-232-tai-lieu-bai-giang')}</p>
            </div>
          </Link>

          <Link
            href="/teacher/moderation"
            className="flex items-center gap-3 p-3 rounded-xl border bg-card hover:bg-accent hover:border-primary/40 transition-colors"
          >
            <div className="grid size-10 place-items-center rounded-lg bg-success/10 text-success">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <p className="font-semibold text-sm">{tUi('auto-059-duyet-dong-gop')}</p>
              <p className="text-xs text-muted-foreground">{tUi('auto-117-kiem-duyet-hoc-lieu')}</p>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
