'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Cpu,
  FileText,
  Filter,
  Loader2,
  Play,
  RotateCw,
  Server,
  Zap,
} from 'lucide-react';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AdminJob, JobStatus } from '@/types/admin';

function StageBadge({ status }: { status: JobStatus }) {
  const map: Record<
    JobStatus,
    { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: React.ReactNode; color: string }
  > = {
    queued: { label: 'Đang xếp hàng (Queued)', variant: 'secondary', icon: <Clock className="size-3" />, color: 'text-amber-500' },
    extracting: { label: 'Đang trích xuất (Extracting)', variant: 'default', icon: <Loader2 className="size-3 animate-spin" />, color: 'text-blue-500' },
    embedding: { label: 'Đang nhúng vector (Embedding)', variant: 'default', icon: <Cpu className="size-3 animate-spin text-purple-400" />, color: 'text-purple-500' },
    ready: { label: 'Đã sẵn sàng RAG (Ready)', variant: 'outline', icon: <CheckCircle2 className="size-3 text-emerald-500" />, color: 'text-emerald-500' },
    failed: { label: 'Lỗi xử lý (Failed)', variant: 'destructive', icon: <AlertTriangle className="size-3" />, color: 'text-destructive' },
  };
  const { label, variant, icon } = map[status] ?? map.queued;
  return (
    <Badge variant={variant} className="gap-1.5 font-medium">
      {icon} {label}
    </Badge>
  );
}

export function AdminJobsView() {
  const tUi = useTranslations('sharedUi');
  const tNav = useTranslations('nav');
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['admin', 'jobs', statusFilter],
    queryFn: () => adminService.listJobs(statusFilter),
    refetchInterval: 3000,
  });

  const retryMutation = useMutation({
    mutationFn: (jobId: string) => adminService.retryJob(jobId),
    onSuccess: (job) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      toast.success(`Đang thử lại tài liệu: ${job.documentTitle}`);
    },
    onError: () => toast.error('Không thể kích hoạt thử lại'),
  });

  const cancelMutation = useMutation({
    mutationFn: (jobId: string) => adminService.cancelJob(jobId),
    onSuccess: (job) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      toast.warning(`Đã hủy xử lý: ${job.documentTitle}`);
    },
    onError: () => toast.error('Không thể hủy tác vụ'),
  });

  const triggerMutation = useMutation({
    mutationFn: (jobId: string) => adminService.triggerJob(jobId),
    onSuccess: (job) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      toast.success(`Bắt đầu xử lý: ${job.documentTitle}`);
    },
  });

  const total = jobs.length;
  const processingCount = jobs.filter((j) => j.status === 'extracting' || j.status === 'embedding').length;
  const queuedCount = jobs.filter((j) => j.status === 'queued').length;
  const readyCount = jobs.filter((j) => j.status === 'ready').length;
  const failedCount = jobs.filter((j) => j.status === 'failed').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={tUi('auto-086-hang-doi-xu-ly-tai-lieu')}
        description={tUi('auto-323-duong-ong-chuyen-doi-tai-lieu-hoc-tap-xep-')}
        eyebrow={tNav('sections.admin')}
        icon={<Server className="size-6 text-primary" />}
      />

      {/* SUMMARY STATS */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border/60">
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">{tUi('auto-312-dang-xu-ly-active')}</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-primary">{processingCount}</span>
              <span className="text-xs text-muted-foreground">{tUi('auto-300-tai-lieu')}</span>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60">
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">{tUi('auto-038-cho-trong-hang-doi')}</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-500">{queuedCount}</span>
              <span className="text-xs text-muted-foreground">{tUi('auto-300-tai-lieu')}</span>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60">
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">{tUi('auto-196-san-sang-tra-cuu-rag')}</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-emerald-500">{readyCount}</span>
              <span className="text-xs text-muted-foreground">{tUi('auto-300-tai-lieu')}</span>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60">
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground uppercase font-medium">{tUi('auto-075-gap-su-co-loi')}</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-destructive">{failedCount}</span>
              <span className="text-xs text-muted-foreground">{tUi('auto-300-tai-lieu')}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* FILTER TABS */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList>
            <TabsTrigger value="all">{tUi('auto-247-tat-ca')}{total})</TabsTrigger>
            <TabsTrigger value="extracting">{tUi('auto-228-trich-xuat')}</TabsTrigger>
            <TabsTrigger value="embedding">Embedding</TabsTrigger>
            <TabsTrigger value="queued">{tUi('auto-081-hang-doi')}</TabsTrigger>
            <TabsTrigger value="ready">{tUi('auto-195-san-sang')}</TabsTrigger>
            <TabsTrigger value="failed">{tUi('auto-128-loi')}{failedCount})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* JOB CARDS */}
      {isLoading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      ) : jobs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {tUi('auto-113-khong-co-tai-lieu-nao-trong-trang-thai-da-')}</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {jobs.map((job) => (
            <Card key={job.id} className={job.status === 'failed' ? 'border-destructive/40' : 'border-border/60'}>
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText className="size-4 text-primary shrink-0" />
                      <CardTitle className="text-base font-semibold">{job.documentTitle}</CardTitle>
                    </div>
                    <CardDescription className="text-xs">
                      {tUi('auto-098-hoc-phan')}{' '}<span className="font-medium text-foreground">{job.courseName}</span> {tUi('auto-340-tep')}{' '}{job.fileSize} {tUi('auto-339-tai-len-boi')}{' '}{job.uploadedBy}
                    </CardDescription>
                  </div>
                  <StageBadge status={job.status} />
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                {/* PROGRESS BAR FOR ACTIVE JOBS */}
                {(job.status === 'extracting' || job.status === 'embedding') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{tUi('auto-223-tien-do-xu-ly-duong-ong')}</span>
                      <span className="font-semibold text-primary">{job.progress}%</span>
                    </div>
                    <Progress value={job.progress} className="h-2" />
                  </div>
                )}

                {/* ERROR MESSAGE IF FAILED */}
                {job.error && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-start gap-2">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                    <span>{tUi('auto-129-loi')}{' '}{job.error}</span>
                  </div>
                )}

                {/* META AND ACTIONS */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1 border-t text-xs text-muted-foreground">
                  <div className="flex flex-wrap gap-4">
                    <span>
                      {tUi('auto-246-tao')}{' '}{new Date(job.createdAt).toLocaleTimeString('vi-VN')}
                    </span>
                    {job.processingTimeMs > 0 && (
                      <span>
                        {tUi('auto-218-thoi-gian-xu-ly')}{' '}{(job.processingTimeMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {job.status === 'queued' && (
                      <Button
                        size="sm"
                        variant="default"
                        className="h-8 gap-1 text-xs"
                        onClick={() => triggerMutation.mutate(job.id)}
                        disabled={triggerMutation.isPending}
                      >
                        <Play className="size-3" />
                        {tUi('auto-010-bat-dau-xu-ly')}</Button>
                    )}

                    {job.status === 'failed' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs border-destructive/40 text-destructive hover:bg-destructive/10"
                        onClick={() => retryMutation.mutate(job.id)}
                        disabled={retryMutation.isPending}
                      >
                        <RotateCw className="size-3" />
                        {tUi('auto-219-thu-lai')}</Button>
                    )}

                    {(job.status === 'queued' || job.status === 'extracting' || job.status === 'embedding') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 gap-1 text-xs text-muted-foreground hover:text-destructive"
                        onClick={() => cancelMutation.mutate(job.id)}
                        disabled={cancelMutation.isPending}
                      >
                        <Ban className="size-3" />
                        {tUi('auto-101-huy')}</Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
