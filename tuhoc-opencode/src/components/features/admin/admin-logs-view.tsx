'use client';

import { useTranslations } from 'next-intl';
import { Download, FileText, Terminal } from 'lucide-react';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const MOCK_LOGS = [
  { timestamp: new Date().toISOString(), level: 'info' as const, service: 'rag-sync', message: 'Corpus sync completed: 142 chunks indexed' },
  { timestamp: new Date(Date.now() - 3600_000).toISOString(), level: 'info' as const, service: 'cache', message: 'Purged 38 expired cache entries' },
  { timestamp: new Date(Date.now() - 7200_000).toISOString(), level: 'warn' as const, service: 'quota', message: 'User usr_student_04 approaching daily quota (28/30)' },
  { timestamp: new Date(Date.now() - 10800_000).toISOString(), level: 'error' as const, service: 'email', message: 'SMTP timeout when sending SUS reminder' },
  { timestamp: new Date(Date.now() - 14400_000).toISOString(), level: 'info' as const, service: 'ai-router', message: 'FAQ cache hit rate today: 48.2%' },
  { timestamp: new Date(Date.now() - 18000_000).toISOString(), level: 'info' as const, service: 'judge', message: 'Judge worker pool healthy — 4 workers active' },
];

const LEVEL_STYLES: Record<string, string> = {
  info: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  warn: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  error: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  critical: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
};

export function AdminLogsView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('admin.logs');

  async function exportCsv() {
    const csv = await adminService.exportSystemLogsCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `system-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          icon={<Terminal className="size-6" />}
        />
        <Button variant="outline" onClick={exportCsv}>
          <Download className="mr-2 size-4" />
          {t('exportCsv')}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <FileText className="size-4" />
            {tUi('auto-169-nhat-ky-gan-nhat-6-muc-du-lieu-mo-phong')}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('timestamp')}</TableHead>
                <TableHead>{t('level')}</TableHead>
                <TableHead>{t('service')}</TableHead>
                <TableHead>{t('message')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {MOCK_LOGS.map((log, i) => (
                <TableRow key={i}>
                  <TableCell className="text-xs whitespace-nowrap font-mono">
                    {new Date(log.timestamp).toLocaleString('vi-VN')}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL_STYLES[log.level] ?? ''}`}
                    >
                      {log.level}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-xs">
                      {log.service}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">{log.message}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
