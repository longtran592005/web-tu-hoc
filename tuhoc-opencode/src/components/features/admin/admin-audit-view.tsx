'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Download, Filter, ScrollText, Search } from 'lucide-react';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AuditLogEntry, AuditLogFilters } from '@/types/admin';

const LEVEL_COLORS: Record<AuditLogEntry['level'], string> = {
  info: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  warn: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  warning: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  error: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  critical: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
};

export function AdminAuditView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('admin.audit');
  const [filters, setFilters] = useState<AuditLogFilters>({ pageSize: 50 });

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['admin', 'audit', filters],
    queryFn: () => adminService.listAuditLogs(filters),
  });

  function patch(p: Partial<AuditLogFilters>) {
    setFilters((f) => ({ ...f, ...p }));
  }

  async function exportCsv() {
    const csv = await adminService.exportAuditLogsCsv(filters);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          icon={<ScrollText className="size-6" />}
        />
        <Button variant="outline" onClick={exportCsv}>
          <Download className="mr-2 size-4" />
          {t('exportCsv')}
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Filter className="size-4" />
            {tUi('auto-014-bo-loc')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-48">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                placeholder={t('searchPlaceholder')}
                className="pl-10"
                value={filters.search ?? ''}
                onChange={(e) => patch({ search: e.target.value || undefined })}
              />
            </div>
            <Select
              value={filters.actorRole ?? 'all'}
              onValueChange={(v) => patch({ actorRole: v === 'all' ? undefined : v })}
            >
              <SelectTrigger className="w-36">
                <SelectValue placeholder={t('filterRole')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tUi('auto-251-tat-ca-vai-tro')}</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="teacher">{tUi('auto-069-giang-vien')}</SelectItem>
                <SelectItem value="student">{tUi('auto-194-sinh-vien')}</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filters.level ?? 'all'}
              onValueChange={(v) => patch({ level: v === 'all' ? undefined : v })}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder={t('filterLevel')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tUi('auto-249-tat-ca-muc')}</SelectItem>
                <SelectItem value="info">Info</SelectItem>
                <SelectItem value="warn">Warn</SelectItem>
                <SelectItem value="error">Error</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('time')}</TableHead>
                <TableHead>{t('actor')}</TableHead>
                <TableHead>{t('role')}</TableHead>
                <TableHead>{t('action')}</TableHead>
                <TableHead>{t('target')}</TableHead>
                <TableHead className="max-w-xs">{t('description')}</TableHead>
                <TableHead>{t('level')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                    {tUi('auto-310-dang-tai')}</TableCell>
                </TableRow>
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                    {tUi('auto-111-khong-co-nhat-ky-nao-khop-bo-loc')}</TableCell>
                </TableRow>
              ) : (
                logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </TableCell>
                    <TableCell className="font-medium text-sm">{log.actorName}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-xs">
                        {log.actorRole}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{log.action}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{log.targetType}</TableCell>
                    <TableCell className="text-xs max-w-xs truncate" title={log.description}>
                      {log.description}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL_COLORS[log.level] ?? ''}`}
                      >
                        {log.level}
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
