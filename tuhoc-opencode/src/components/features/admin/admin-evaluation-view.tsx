'use client';

import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

interface MetricItem {
  label: string;
  value: number;
  baseline?: number;
  inverse?: boolean;
  isMs?: boolean;
  icon: ReactNode;
}
import { toast } from 'sonner';
import {
  Activity,
  BarChart3,
  CheckCircle,
  ClipboardList,
  Download,
  Loader2,
  Play,
  Target,
  TrendingUp,
} from 'lucide-react';
import { env } from '@/lib/env';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { SimulatedDataBadge } from '@/components/common/simulated-data-badge';
import { UnderDevelopment } from '@/components/common/under-development';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function AdminEvaluationView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('admin.evaluation');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();
  const [runningId, setRunningId] = useState<string | null>(null);

  // DATA-1: /admin/evaluation/runs + /admin/evaluation/sus là STUB 501 theo
  // hợp đồng — không gọi khi chạy thật; chế độ mock vẫn chạy đầy đủ (dữ liệu
  // mô phỏng) để E2E Mốc 7c kiểm tra được luồng chạy + xuất file.
  const { data: runs = [] } = useQuery({
    queryKey: ['admin', 'rag-runs'],
    queryFn: () => adminService.listRagEvaluationRuns(),
    enabled: env.useMock,
  });

  const { data: susAnalytics } = useQuery({
    queryKey: ['admin', 'sus-analytics'],
    queryFn: () => adminService.getSusAnalytics(),
    enabled: env.useMock,
  });

  const runMutation = useMutation({
    mutationFn: () => adminService.runRagEvaluation(),
    onSuccess: (run) => {
      setRunningId(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'rag-runs'] });
      toast.success(`Đánh giá RAG hoàn tất — Accuracy: ${(run.accuracy * 100).toFixed(1)}%`);
    },
    onMutate: () => setRunningId('pending'),
  });

  const latestRun = runs[0];

  async function downloadRun(runId: string, format: 'json' | 'csv') {
    const content = await adminService.exportRagEvaluation(runId, format);
    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rag-eval-${runId}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          icon={<BarChart3 className="size-6" />}
        />
        <SimulatedDataBadge />
      </div>

      {/* DATA-1: backend trả 501 cho evaluation/sus — khối "Sắp ra mắt" chỉ hiện ở chế độ thật */}
      {!env.useMock ? (
        <UnderDevelopment
          featureName={t('title')}
          description={tCommon('underDevelopmentFeatureDesc', { feature: t('title') })}
        />
      ) : null}

      <Tabs defaultValue="rag">
        <TabsList>
          <TabsTrigger value="rag">{t('ragTab')}</TabsTrigger>
          <TabsTrigger value="sus">{t('susTab')}</TabsTrigger>
        </TabsList>

        {/* ── RAG Evaluation ── */}
        <TabsContent value="rag" className="space-y-6">
          <div className="flex items-center gap-3">
            <Button
              onClick={() => runMutation.mutate()}
              disabled={runMutation.isPending}
            >
              {runMutation.isPending ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Play className="mr-2 size-4" />
              )}
              {runMutation.isPending ? t('runningEval') : t('runEval')}
            </Button>
            <p className="text-sm text-muted-foreground">{t('mockNotice')}</p>
          </div>

          {/* Latest run metrics */}
          {latestRun && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  { label: t('accuracy'), value: latestRun.accuracy, baseline: latestRun.baselineAccuracy, icon: <Target className="size-4" /> },
                  { label: t('citationPrecision'), value: latestRun.citationPrecision, icon: <CheckCircle className="size-4" /> },
                  { label: t('correctRefusal'), value: latestRun.correctRefusalRate, icon: <TrendingUp className="size-4" /> },
                  { label: t('falseRefusal'), value: latestRun.falseRefusalRate, inverse: true, icon: <Activity className="size-4" /> },
                  { label: t('cacheHit'), value: latestRun.cacheHitRate, icon: <Activity className="size-4" /> },
                  { label: t('latency'), value: latestRun.avgLatencyMs, isMs: true, baseline: latestRun.baselineAvgLatencyMs, icon: <ClipboardList className="size-4" /> },
                ] as MetricItem[]
              ).map(({ label, value, baseline, inverse, isMs, icon }) => (
                <Card key={label}>
                  <CardContent className="pt-4">
                    <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                      {icon}
                      {label}
                    </div>
                    <p className="text-2xl font-bold">
                      {isMs ? `${value}ms` : `${(+value * 100).toFixed(1)}%`}
                    </p>
                    {baseline !== undefined && !isMs && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {t('vsBaseline')}: {(+baseline * 100).toFixed(1)}%{' '}
                        <Badge variant={inverse ? 'destructive' : 'default'} className="text-xs">
                          {inverse ? '↑' : '↑'} +{((+value - +baseline) * 100).toFixed(1)}pp
                        </Badge>
                      </p>
                    )}
                    {baseline !== undefined && isMs && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {t('vsBaseline')}: {baseline}ms{' '}
                        <Badge variant="default" className="text-xs">
                          ↓ {baseline - +value}{' '}{tUi('auto-297-ms-nhanh-hon')}</Badge>
                      </p>
                    )}
                    {!isMs && (
                      <Progress
                        value={+value * 100}
                        className="mt-2 h-1.5"
                      />
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* History table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('historyTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('timestamp')}</TableHead>
                    <TableHead>{t('questions')}</TableHead>
                    <TableHead>{t('accuracy')}</TableHead>
                    <TableHead>{t('citationPrecision')}</TableHead>
                    <TableHead>{t('cacheHit')}</TableHead>
                    <TableHead>{t('latency')}</TableHead>
                    <TableHead>{tUi('auto-139-mo-phong')}</TableHead>
                    <TableHead>{tUi('auto-275-xuat')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run) => (
                    <TableRow key={run.id}>
                      <TableCell className="text-xs">
                        {new Date(run.timestamp).toLocaleString('vi-VN')}
                      </TableCell>
                      <TableCell>{run.totalQuestions}</TableCell>
                      <TableCell>{(run.accuracy * 100).toFixed(1)}%</TableCell>
                      <TableCell>{(run.citationPrecision * 100).toFixed(1)}%</TableCell>
                      <TableCell>{(run.cacheHitRate * 100).toFixed(1)}%</TableCell>
                      <TableCell>{run.avgLatencyMs}ms</TableCell>
                      <TableCell>
                        {run.simulated && (
                          <Badge variant="outline" className="text-xs">{tUi('auto-139-mo-phong')}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => downloadRun(run.id, 'json')}
                          >
                            <Download className="size-3 mr-1" />
                            {t('exportJson')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => downloadRun(run.id, 'csv')}
                          >
                            <Download className="size-3 mr-1" />
                            {t('exportCsv')}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── SUS Survey ── */}
        <TabsContent value="sus" className="space-y-6">
          {susAnalytics && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                  <CardContent className="pt-4">
                    <p className="text-sm text-muted-foreground">{t('susCount')}</p>
                    <p className="text-3xl font-bold">{susAnalytics.responsesCount}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4">
                    <p className="text-sm text-muted-foreground">{t('susAverage')}</p>
                    <p className="text-3xl font-bold">{susAnalytics.averageScore}</p>
                    <Progress value={susAnalytics.averageScore} className="mt-2 h-2" />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4">
                    <p className="text-sm text-muted-foreground">{t('susGrade')}</p>
                    <p className="text-3xl font-bold text-green-600">{susAnalytics.grade}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {susAnalytics.grade === 'A+' ? 'Xuất sắc' : susAnalytics.grade === 'A' ? 'Tốt' : 'Trung bình'}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t('susDistribution')}</CardTitle>
                  <CardDescription>{t('susAnalyticsTitle')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(
                    [
                      ['excellent', t('susExcellent'), 'bg-green-500'],
                      ['good', t('susGood'), 'bg-blue-500'],
                      ['ok', t('susOk'), 'bg-yellow-500'],
                      ['poor', t('susPoor'), 'bg-red-500'],
                    ] as const
                  ).map(([key, label, color]) => {
                    const count = susAnalytics.distribution[key];
                    const pct = Math.round((count / susAnalytics.responsesCount) * 100);
                    return (
                      <div key={key}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span>{label}</span>
                          <span className="font-medium">{count} ({pct}%)</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-secondary">
                          <div
                            className={`h-2 rounded-full ${color}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
