'use client';

import { useState } from 'react';
import { DatabaseBackup, Download, Loader2, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { env } from '@/lib/env';
import { getErrorMessage } from '@/lib/errors';
import { STORAGE_KEYS } from '@/lib/constants';
import { sessionStore, storage } from '@/lib/storage';
import { studyService } from '@/services';
import { resetLearningDemoData } from '@/services/mock/learning-store';
import { resetAiDemoData } from '@/services/mock/ai.mock';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { toast } from 'sonner';

/**
 * Cài đặt dữ liệu của bản demo: đặt lại cài đặt/dữ liệu cục bộ và xuất báo cáo
 * thời gian học ra CSV (dùng chính endpoint export của module theo dõi).
 */
export function DataSettings() {
  const t = useTranslations('settings.data');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [resetting, setResetting] = useState(false);

  const resetDemo = async () => {
    setResetting(true);
    try {
      // Bản demo là mock trong bộ nhớ: xoá cài đặt cục bộ rồi tải lại để khôi phục trạng thái ban đầu.
      storage.remove(STORAGE_KEYS.settings);
      storage.remove(STORAGE_KEYS.documentFilters);
      storage.remove(STORAGE_KEYS.searchHistory);
      storage.remove(STORAGE_KEYS.pomodoro);
      storage.remove(STORAGE_KEYS.advisorPrefs);
      storage.remove(STORAGE_KEYS.aiDraft);
      sessionStore.remove(STORAGE_KEYS.aiDraft);
      storage.remove(STORAGE_KEYS.quizDraft);
      storage.remove(STORAGE_KEYS.placementDraft);
      storage.remove(STORAGE_KEYS.graphFilters);
      storage.remove(STORAGE_KEYS.roadmapView);
      // Xoá hội thoại AI, quota, cache, phiếu chuyển giảng viên đã lưu cho mọi tài khoản demo.
      if (env.useMock) resetAiDemoData();
      else storage.remove(STORAGE_KEYS.aiState);
      // Xoá cả dữ liệu học tập của mốc 4: bộ thẻ, lượt ôn, lượt làm bài, lộ trình,
      // kết quả kiểm tra đầu vào, khảo sát nghề nghiệp và sự kiện học tập.
      if (env.useMock) resetLearningDemoData();
      else storage.remove(STORAGE_KEYS.learningState);
      toast.success(t('resetDemoSuccess'));
      window.setTimeout(() => window.location.reload(), 600);
    } finally {
      setResetting(false);
      setConfirmOpen(false);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const csv = await studyService.exportCsv({});
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `alh-study-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(t('exportData'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <DatabaseBackup className="size-4 text-primary" aria-hidden="true" />
            {t('title')}
          </CardTitle>
          <CardDescription>{t('resetDemoHint')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
              {exporting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
              {t('exportData')}
            </Button>
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setConfirmOpen(true)}>
              <RotateCcw className="size-4" aria-hidden="true" />
              {t('resetDemo')}
            </Button>
          </div>

          {env.useMock ? (
            <p className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning-foreground">
              {t('resetDemoHint')} (NEXT_PUBLIC_USE_MOCK=true)
            </p>
          ) : null}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('resetDemo')}
        description={t('resetDemoHint')}
        confirmLabel={t('resetDemo')}
        cancelLabel="Hủy"
        destructive
        loading={resetting}
        onConfirm={resetDemo}
      />
    </>
  );
}
