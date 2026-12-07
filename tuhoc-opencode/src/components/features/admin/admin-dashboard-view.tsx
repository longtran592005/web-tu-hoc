'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  GraduationCap,
  Layers,
  ListOrdered,
  Receipt,
  ScrollText,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Youtube,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { SimulatedDataBadge } from '@/components/common/simulated-data-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AdminDashboardView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('admin.dashboard');
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');

  const { data: users = [] } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => adminService.listUsers(),
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['admin', 'courses'],
    queryFn: () => adminService.listCourses(),
  });

  // DATA-1: /admin/ai/cost-analytics là STUB 501 theo hợp đồng — không gọi khi
  // chạy thật (tránh 501 trên console); thẻ AI hiển thị nhãn "Sắp ra mắt".
  const { data: aiCost = undefined } = useQuery({
    queryKey: ['admin', 'ai-cost'],
    queryFn: () => adminService.getAiCostAnalytics(),
    enabled: false,
  });

  const { data: jobs = [] } = useQuery({
    queryKey: ['admin', 'jobs'],
    queryFn: () => adminService.listJobs(),
  });

  const { data: ytStatus } = useQuery({
    queryKey: ['admin', 'youtube-status'],
    queryFn: () => adminService.getYouTubeStatus(),
  });

  const { data: recentLogs = [] } = useQuery({
    queryKey: ['admin', 'audit-recent'],
    queryFn: () => adminService.listAuditLogs({ pageSize: 5 }),
  });

  const totalSpent = aiCost?.currentSpendUsd ?? 0;
  const ceiling = aiCost?.budgetCeilingUsd ?? 0;
  const spentPct = ceiling > 0 ? Math.round((totalSpent / ceiling) * 100) : 0;
  const isBudgetWarning = spentPct >= 70;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.admin')}
        />
        <SimulatedDataBadge />
      </div>

      {/* CẢNH BÁO NGÂN SÁCH NẾU >= 70% */}
      {isBudgetWarning ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div className="flex-1 space-y-1">
            <h4 className="font-semibold text-sm">{t('budgetAlertTitle')}</h4>
            <p className="text-xs">
              {t('budgetAlertDesc', {
                percent: spentPct,
                spent: totalSpent.toFixed(2),
                limit: ceiling,
              })}
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="border-amber-400 bg-background">
            <Link href="/admin/ai">{tNav('adminAiCost')}</Link>
          </Button>
        </div>
      ) : null}

      {/* STAT CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label={t('totalUsers')}
          value={users.length}
          icon={<Users className="size-4" />}
          accent="primary"
        />
        <StatCard
          label={t('activeCourses')}
          value={courses.length}
          icon={<GraduationCap className="size-4" />}
          accent="info"
        />
        <StatCard
          label={t('monthlyAiCost')}
          value={`$${totalSpent.toFixed(2)}`}
          hint={tCommon('comingSoon')}
          icon={<Receipt className="size-4" />}
          accent="warning"
        />
        <StatCard
          label={t('cacheHitRate')}
          value={`${Math.round((aiCost?.cacheHitRate ?? 0) * 100)}%`}
          hint={tCommon('comingSoon')}
          icon={<Sparkles className="size-4" />}
          accent="success"
        />
        <StatCard
          label={t('pendingJobs')}
          value={jobs.length}
          icon={<ListOrdered className="size-4" />}
          accent="info"
        />
      </div>

      {/* QUICK ACTIONS / MODULES GRID */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="size-4 text-primary" />
              {tNav('adminUsers')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-188-quan-ly-tai-khoan-nhap-csv-sinh-vien-phan-')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/users">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <GraduationCap className="size-4 text-info" />
              {tNav('adminCourses')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-185-quan-ly-danh-muc-hoc-phan-kiem-soat-xoa-an')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/courses">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="size-4 text-amber-500" />
              {tNav('adminAiCost')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-173-phan-tich-chi-phi-ai-theo-ngay-mon-lop-tra')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/ai">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Settings2 className="size-4 text-emerald-500" />
              {tNav('adminAiConfig')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-049-cau-hinh-quota-nguong-vector-mo-hinh-va-uo')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/ai/config">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="size-4 text-purple-500" />
              {tNav('evaluation')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-028-chay-bo-danh-gia-rag-theo-bo-cau-hoi-vang-')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/evaluation">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ListOrdered className="size-4 text-blue-500" />
              {tNav('adminQueue')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-205-theo-doi-va-kich-hoat-cac-tac-vu-nen-dong-')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/jobs">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="size-4 text-red-500" />
              {tNav('adminAudit')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-170-nhat-ky-kiem-toan-toan-bo-hoat-dong-nhay-c')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/audit">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ScrollText className="size-4 text-slate-500" />
              {tNav('adminLogs')}
            </CardTitle>
            <CardDescription className="text-xs">
              {tUi('auto-271-xem-su-kien-ky-thuat-he-thong-va-xuat-nhat')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" size="sm" className="w-full justify-between">
              <Link href="/admin/logs">
                <span>{tUi('auto-227-truy-cap')}</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* SYSTEM INTEGRATION STATUS */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Youtube className="size-4 text-red-500" />
            {t('youtubeStatusTitle')}
          </CardTitle>
          <CardDescription className="text-xs">
            {t('youtubeStatusDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3 text-xs">
            <div className="rounded-lg border p-3 space-y-1">
              <span className="text-muted-foreground">{t('youtubeApiKey')}</span>
              <div>
                <Badge variant={ytStatus?.apiKeyConfigured ? 'secondary' : 'outline'} className={ytStatus?.apiKeyConfigured ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : ''}>
                  {ytStatus?.apiKeyConfigured ? t('youtubeApiKeyConfigured') : t('youtubeApiKeyMissing')}
                </Badge>
              </div>
            </div>
            <div className="rounded-lg border p-3 space-y-1">
              <span className="text-muted-foreground">{t('youtubeYtDlp')}</span>
              <div>
                <Badge variant={ytStatus?.ytDlpAvailable ? 'secondary' : 'outline'} className={ytStatus?.ytDlpAvailable ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}>
                  {ytStatus?.ytDlpAvailable ? t('youtubeYtDlpAvailable') : t('youtubeYtDlpMissing')}
                </Badge>
              </div>
            </div>
            <div className="rounded-lg border p-3 space-y-1">
              <span className="text-muted-foreground">{t('youtubeLastSuccess')}</span>
              <div className="font-medium">
                {ytStatus?.lastSuccessAt ? new Date(ytStatus.lastSuccessAt).toLocaleString('vi-VN') : t('youtubeNeverSuccess')}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* RECENT AUDIT LOGS */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base">{t('recentAudit')}</CardTitle>
            <CardDescription className="text-xs">{tUi('auto-042-cac-su-kien-bao-mat-va-quan-tri-gan-nhat')}</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/audit">{t('viewAllAudit')}</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="divide-y rounded-md border text-sm">
            {recentLogs.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">{tUi('auto-022-chua-co-ban-ghi-nhat-ky')}</p>
            ) : (
              recentLogs.map((log) => (
                <div key={log.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs">{log.action}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {log.actorRole}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className={
                          log.level === 'warn' || log.level === 'warning'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                            : log.level === 'error' || log.level === 'critical'
                            ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                            : ''
                        }
                      >
                        {log.level}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{log.description}</p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <div>{log.actorName}</div>
                    <div className="text-[11px]">{new Date(log.createdAt).toLocaleString('vi-VN')}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
