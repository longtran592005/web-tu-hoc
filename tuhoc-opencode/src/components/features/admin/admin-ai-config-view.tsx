'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  Bot,
  BookMarked,
  Brain,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Map,
  MessageSquare,
  RefreshCw,
  Save,
  Settings2,
  Zap,
} from 'lucide-react';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { SimulatedDataBadge } from '@/components/common/simulated-data-badge';
import { UnderDevelopment } from '@/components/common/under-development';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { AiConfig } from '@/types/ai';

export function AdminAiConfigView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('admin.aiConfig');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();

  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [showRouting, setShowRouting] = useState(false);
  const [localConfig, setLocalConfig] = useState<AiConfig | null>(null);

  const { data: serverConfig, isLoading } = useQuery({
    queryKey: ['admin', 'ai-config'],
    queryFn: () => adminService.getAiConfig(),
  });

  useEffect(() => {
    if (serverConfig && !localConfig) {
      setLocalConfig({ ...serverConfig });
    }
  }, [serverConfig, localConfig]);

  const config = localConfig ?? serverConfig;

  const saveMutation = useMutation({
    mutationFn: (cfg: AiConfig) => adminService.saveAiConfig(cfg),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'ai-config'] });
      toast.success(t('saveConfig') + ' ✓');
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => adminService.restoreDefaultAiConfig(),
    onSuccess: (data) => {
      setLocalConfig({ ...data });
      queryClient.invalidateQueries({ queryKey: ['admin', 'ai-config'] });
      toast.success(t('restoreDefaults') + ' ✓');
    },
  });

  // DATA-1: /admin/ai/config/impact là STUB 501 theo hợp đồng — không gọi khi
  // chạy thật; khối preview hiển thị "Sắp ra mắt" thay cho số liệu ước lượng.
  const { data: impact = null } = useQuery({
    queryKey: ['admin', 'ai-config-impact', config],
    queryFn: () => adminService.estimateConfigImpact(config as AiConfig),
    enabled: false,
  });

  function patchConfig(patch: Partial<AiConfig>) {
    setLocalConfig((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  function patchQuota(role: 'student' | 'teacher' | 'admin', val: number) {
    setLocalConfig((prev) =>
      prev
        ? { ...prev, defaultQuotaByRole: { ...prev.defaultQuotaByRole, [role]: val } }
        : prev
    );
  }

  function patchFeature(key: keyof AiConfig['features'], val: boolean) {
    setLocalConfig((prev) =>
      prev ? { ...prev, features: { ...prev.features, [key]: val } } : prev
    );
  }

  function patchRouting(key: keyof AiConfig['routing'], val: boolean) {
    setLocalConfig((prev) =>
      prev ? { ...prev, routing: { ...prev.routing, [key]: val } } : prev
    );
  }

  if (isLoading || !config) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const featureIcons: Record<string, React.ReactNode> = {
    summary: <BookMarked className="size-4" />,
    flashcard: <Brain className="size-4" />,
    quizGeneration: <FlaskConical className="size-4" />,
    codeExplain: <Bot className="size-4" />,
    essayFeedback: <MessageSquare className="size-4" />,
    roadmapTuning: <Map className="size-4" />,
    careerAdvice: <Zap className="size-4" />,
  };

  const featureKeys = Object.keys(config.features) as (keyof AiConfig['features'])[];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          icon={<Settings2 className="size-6" />}
        />
        <SimulatedDataBadge />
      </div>

      {/* Global toggle */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">{t('enabled')}</p>
              <p className="text-sm text-muted-foreground">
                {config.enabled ? 'AI đang bật' : 'AI đang TẮT — sinh viên thấy "Tạm tắt"'}
              </p>
            </div>
            <Switch
              checked={config.enabled}
              onCheckedChange={(v) => patchConfig({ enabled: v })}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Quota */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{tUi('auto-090-han-ngach-hang-ngay')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {(['student', 'teacher', 'admin'] as const).map((role) => (
              <div key={role} className="flex items-center gap-4">
                <Label className="w-40 capitalize">{t(`quota${role.charAt(0).toUpperCase()}${role.slice(1)}` as Parameters<typeof t>[0])}</Label>
                <Input
                  type="number"
                  min={1}
                  max={1000}
                  value={config.defaultQuotaByRole[role]}
                  onChange={(e) => patchQuota(role, +e.target.value)}
                  className="w-28"
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Thresholds */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{tUi('auto-164-nguong-vector-gioi-han')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {(
              [
                ['cacheThreshold', 'cacheSimilarityThreshold', 0, 1, 0.01],
                ['docThreshold', 'documentRetrievalThreshold', 0, 1, 0.01],
                ['faqThreshold', 'faqSimilarityThreshold', 0, 1, 0.01],
                ['forumThreshold', 'forumSimilarityThreshold', 0, 1, 0.01],
                ['maxChars', 'maxInputCharacters', 100, 10000, 100],
                ['monthlyLimit', 'monthlySpendLimitUsd', 10, 1000, 5],
              ] as const
            ).map(([labelKey, field, min, max, step]) => (
              <div key={field} className="flex items-center gap-4">
                <Label className="w-48">{t(labelKey as Parameters<typeof t>[0])}</Label>
                <Input
                  type="number"
                  min={min}
                  max={max}
                  step={step}
                  value={config[field as keyof AiConfig] as number}
                  onChange={(e) => patchConfig({ [field]: +e.target.value } as Partial<AiConfig>)}
                  className="w-28"
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Features */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('features')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featureKeys.map((key) => (
              <div key={key} className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  {featureIcons[key]}
                  <span className="text-sm">{t(`feature${key.charAt(0).toUpperCase()}${key.slice(1)}` as Parameters<typeof t>[0])}</span>
                </div>
                <Switch
                  checked={config.features[key]}
                  onCheckedChange={(v) => patchFeature(key, v)}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Routing */}
      <Card>
        <CardHeader>
          <button
            className="flex w-full items-center justify-between text-left"
            onClick={() => setShowRouting((v) => !v)}
          >
            <CardTitle className="text-base">{t('routing')}</CardTitle>
            {showRouting ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        </CardHeader>
        {showRouting && (
          <CardContent>
            <div className="space-y-3">
              {(
                [
                  ['faqFirst', 'Ưu tiên tra FAQ'],
                  ['cacheFirst', 'Ưu tiên tra Cache'],
                  ['forumFallback', 'Dùng câu hỏi diễn đàn thay thế'],
                  ['escalateToTeacher', 'Leo thang lên giảng viên'],
                  ['allowGeneralKnowledge', 'Cho phép kiến thức chung'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-sm">{label}</span>
                  <Switch
                    checked={config.routing[key]}
                    onCheckedChange={(v) => patchRouting(key, v)}
                  />
                </div>
              ))}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Impact preview — endpoint 501 theo hợp đồng, hiển thị "Sắp ra mắt" */}
      {impact ? (
        <Card className="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30">
          <CardHeader>
            <CardTitle className="text-base">{t('impactPreview')}</CardTitle>
            <CardDescription>{tUi('auto-336-uoc-tinh-so-voi-cau-hinh-goc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-4">
            <Badge variant="outline" className="text-sm">
              {t('tokenReduction', { percent: impact.estimatedTokenReductionPercent })}
            </Badge>
            <Badge variant="outline" className="text-sm">
              {t('costSaved', { amount: impact.estimatedCostSavedUsd.toFixed(2) })}
            </Badge>
          </CardContent>
        </Card>
      ) : (
        <UnderDevelopment
          featureName={t('impactPreview')}
          description={tCommon('underDevelopmentFeatureDesc', { feature: t('impactPreview') })}
        />
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <Button onClick={() => setShowSaveConfirm(true)} disabled={saveMutation.isPending}>
          <Save className="mr-2 size-4" />
          {t('saveConfig')}
        </Button>
        <Button
          variant="outline"
          onClick={() => setShowRestoreConfirm(true)}
          disabled={restoreMutation.isPending}
        >
          <RefreshCw className="mr-2 size-4" />
          {t('restoreDefaults')}
        </Button>
      </div>

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={showSaveConfirm}
        onOpenChange={setShowSaveConfirm}
        title={t('confirmSaveTitle')}
        description={t('confirmSaveDesc')}
        confirmLabel={t('saveConfig')}
        onConfirm={() => config && saveMutation.mutate(config)}
      />
      <ConfirmDialog
        open={showRestoreConfirm}
        onOpenChange={setShowRestoreConfirm}
        title={t('confirmRestoreTitle')}
        description={t('confirmRestoreDesc')}
        confirmLabel={t('restoreDefaults')}
        variant="destructive"
        onConfirm={() => restoreMutation.mutate()}
      />
    </div>
  );
}
