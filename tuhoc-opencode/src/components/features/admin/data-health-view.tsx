'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Database, RefreshCw, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { adminService } from '@/services/admin.service';

const RESTORE_CONFIRMATION_PHRASE = 'RESTORE LOCAL SNAPSHOT';
const TERMINAL_JOB_STATUSES = new Set(['completed', 'succeeded', 'failed', 'rolled_back', 'cancelled']);

export function DataHealthView() {
  const t = useTranslations('admin.dataHealth');
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('');
  const [confirmation, setConfirmation] = useState<string>('');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data, isLoading, isFetching, refetch, error } = useQuery({
    queryKey: ['admin', 'data-health'],
    queryFn: () => adminService.getDataHealth(),
  });

  const snapshotsQuery = useQuery({
    queryKey: ['admin', 'data-restore', 'snapshots'],
    queryFn: () => adminService.listRestoreSnapshots(),
  });

  useEffect(() => {
    const snapshots = snapshotsQuery.data?.snapshots ?? [];
    if (!selectedSnapshotId && snapshots.length > 0) {
      setSelectedSnapshotId(snapshots[0].snapshotId);
    }
  }, [snapshotsQuery.data, selectedSnapshotId]);

  const jobQuery = useQuery({
    queryKey: ['admin', 'data-restore', 'job', activeJobId],
    queryFn: () => adminService.getRestoreJob(activeJobId as string),
    enabled: Boolean(activeJobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status || !TERMINAL_JOB_STATUSES.has(status)) {
        return 2500;
      }
      return false;
    },
  });

  const startRestoreMutation = useMutation({
    mutationFn: () => adminService.startRestore(selectedSnapshotId, confirmation),
    onSuccess: (res) => {
      setSubmitError(null);
      setConfirmation('');
      setActiveJobId(res.jobId);
    },
    onError: (err) => {
      setSubmitError((err as Error).message || 'Failed to queue restore job.');
    },
  });

  const currentJob = jobQuery.data;
  const isJobActive = Boolean(
    activeJobId && (!currentJob || !TERMINAL_JOB_STATUSES.has(currentJob.status)),
  );
  const snapshots = snapshotsQuery.data?.snapshots ?? [];
  const restoreEnabled = snapshotsQuery.data?.enabled ?? false;
  const selectedSnapshot = snapshots.find((s) => s.snapshotId === selectedSnapshotId) ?? snapshots[0];
  const canSubmitRestore =
    restoreEnabled &&
    Boolean(selectedSnapshot) &&
    confirmation === RESTORE_CONFIRMATION_PHRASE &&
    !isJobActive &&
    !startRestoreMutation.isPending;

  if (error) {
    return (
      <Card className="max-w-3xl mx-auto">
        <CardHeader>
          <CardTitle>{t('errorTitle')}</CardTitle>
          <CardDescription>{(error as Error).message}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            {t('refresh')}
          </Button>
        }
      />

      {isLoading || !data ? (
        <div className="h-64 rounded-xl bg-muted animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">{t('version')}</CardDescription>
                <CardTitle className="text-xl">{data.contentVersion}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {t('lastSeeded')} {data.lastSeededAt ? new Date(data.lastSeededAt).toLocaleString('vi-VN') : t('notRecorded')}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">{t('contentTables')}</CardDescription>
                <CardTitle className="text-xl">{data.contentTableCount} / {data.totalTables}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {t('warningsCount')} {data.warningCount}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">{t('ragMode')}</CardDescription>
                <CardTitle className="text-base">{data.ragMode}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Embeddings vector: {data.embeddingsCount}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">{t('overallStatus')}</CardDescription>
                <CardTitle className="text-xl flex items-center gap-2">
                  {data.warningCount === 0 ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" /> {t('pass')}
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-5 w-5 text-amber-600" /> {data.warningCount} {t('warn')}
                    </>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {t('thresholdNote')}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {data.groups.map((g) => (
              <Card key={g.group}>
                <CardHeader className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm flex items-center gap-1.5">
                      <Database className="h-4 w-4 text-primary" />
                      {g.group}
                    </CardTitle>
                    <Badge variant={g.warnings > 0 ? 'destructive' : 'secondary'} className="text-xs">
                      {g.warnings > 0 ? `${g.warnings} ${t('missingLabel')}` : t('okLabel')}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs">
                    {g.tables} {t('tablesUnit')} · {g.totalRows.toLocaleString('vi-VN')} {t('rowsUnit')}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('detailTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">{t('colTable')}</th>
                    <th className="py-2 pr-4">{t('colGroup')}</th>
                    <th className="py-2 pr-4 text-right">{t('colRows')}</th>
                    <th className="py-2 pr-4 text-right">{t('colMin')}</th>
                    <th className="py-2">{t('colStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.tables
                    .filter((row) => row.category === 'NỘI DUNG' || row.category === 'THAM CHIẾU' || row.category === 'MÔ PHỎNG')
                    .map((row) => (
                      <tr key={row.table} className="border-b last:border-0">
                        <td className="py-2 pr-4 font-mono">{row.table}</td>
                        <td className="py-2 pr-4">{row.group}</td>
                        <td className="py-2 pr-4 text-right font-semibold">{row.rows}</td>
                        <td className="py-2 pr-4 text-right text-muted-foreground">{row.min_rows}</td>
                        <td className="py-2">
                          <Badge
                            variant={
                              row.status === 'ĐẠT' || row.status === 'OK'
                                ? 'secondary'
                                : 'destructive'
                            }
                            className="text-[11px]"
                          >
                            {row.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card data-testid="admin-restore-panel">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-destructive" />
                {t('restore.title')}
              </CardTitle>
              <CardDescription>{t('restore.description')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs space-y-1">
                <p className="font-semibold text-destructive">{t('restore.warningTitle')}</p>
                <p className="text-muted-foreground">{t('restore.warningBody')}</p>
              </div>

              {snapshotsQuery.data && !restoreEnabled && (
                <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                  {t('restore.disabledNotice')}
                </p>
              )}

              {snapshots.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t('restore.emptySnapshots')}</p>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="restore-snapshot-select" className="text-xs font-medium">
                      {t('restore.selectLabel')}
                    </label>
                    <select
                      id="restore-snapshot-select"
                      data-testid="restore-snapshot-select"
                      className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                      value={selectedSnapshot?.snapshotId ?? ''}
                      onChange={(e) => setSelectedSnapshotId(e.target.value)}
                      disabled={isJobActive}
                    >
                      {snapshots.map((snap) => (
                        <option key={snap.snapshotId} value={snap.snapshotId}>
                          {snap.createdAt} — {snap.snapshotId.slice(0, 8)} ({snap.alembicRevision})
                        </option>
                      ))}
                    </select>
                    {selectedSnapshot && (
                      <p className="text-[11px] font-mono text-muted-foreground">
                        {t('restore.snapshotMeta', {
                          revision: selectedSnapshot.alembicRevision,
                          pg: selectedSnapshot.postgresVersion ?? '16',
                          assets: selectedSnapshot.assetCount ?? 0,
                          sha: selectedSnapshot.sha256.slice(0, 12),
                        })}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="restore-confirmation-input" className="text-xs font-medium">
                      {t('restore.confirmLabel')}
                    </label>
                    <Input
                      id="restore-confirmation-input"
                      data-testid="restore-confirmation-input"
                      value={confirmation}
                      onChange={(e) => setConfirmation(e.target.value)}
                      placeholder={t('restore.confirmPlaceholder')}
                      disabled={isJobActive || !restoreEnabled}
                    />
                  </div>

                  {submitError && (
                    <p className="text-xs text-destructive" role="alert">
                      {submitError}
                    </p>
                  )}

                  {isJobActive && (
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      {t('restore.activeJobNotice')}
                    </p>
                  )}

                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    data-testid="restore-submit-button"
                    disabled={!canSubmitRestore}
                    onClick={() => startRestoreMutation.mutate()}
                  >
                    {startRestoreMutation.isPending
                      ? t('restore.submittingButton')
                      : t('restore.submitButton')}
                  </Button>
                </div>
              )}

              {currentJob && (
                <div className="rounded-lg border p-3 space-y-2 text-xs" data-testid="restore-job-status">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{t('restore.jobStatusTitle')}</span>
                    <Badge
                      variant={
                        currentJob.status === 'failed'
                          ? 'destructive'
                          : currentJob.status === 'completed' || currentJob.status === 'succeeded'
                            ? 'secondary'
                            : 'outline'
                      }
                    >
                      {currentJob.status} · {currentJob.percent}%
                    </Badge>
                  </div>
                  <p>
                    <span className="text-muted-foreground">{t('restore.phaseLabel')} </span>
                    <span className="font-mono">{currentJob.phase}</span>
                  </p>
                  {currentJob.backupReference && (
                    <p>
                      <span className="text-muted-foreground">{t('restore.backupLabel')} </span>
                      <span className="font-mono">{currentJob.backupReference}</span>
                    </p>
                  )}
                  {currentJob.error && (
                    <p className="text-destructive">
                      <span className="font-medium">{t('restore.errorLabel')} </span>
                      {currentJob.error}
                    </p>
                  )}
                  {(currentJob.status === 'completed' || currentJob.status === 'succeeded') && (
                    <div
                      className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2 text-emerald-800 dark:text-emerald-300"
                      data-testid="restore-relogin-notice"
                    >
                      <p className="font-semibold">{t('restore.successTitle')}</p>
                      <p>{t('restore.reloginNotice')}</p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
