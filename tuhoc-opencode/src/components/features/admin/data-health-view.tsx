'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Database, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { adminService } from '@/services/admin.service';

export function DataHealthView() {
  const t = useTranslations('admin.dataHealth');
  const { data, isLoading, isFetching, refetch, error } = useQuery({
    queryKey: ['admin', 'data-health'],
    queryFn: () => adminService.getDataHealth(),
  });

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
        </>
      )}
    </div>
  );
}
