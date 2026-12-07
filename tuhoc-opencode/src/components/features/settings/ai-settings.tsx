'use client';

import { useQuery } from '@tanstack/react-query';
import { Database, Gauge, Leaf, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { useSettingsStore } from '@/stores/settings.store';
import { aiService } from '@/services';
import { QuotaMeter } from '@/components/common/quota-meter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { AppSettings } from '@/types';

const MODES: AppSettings['ai']['defaultMode'][] = ['rag', 'socratic', 'code-explain', 'career-advice'];
const SCOPES: AppSettings['ai']['defaultScope'][] = ['all', 'school-only', 'personal-only'];

/** Cài đặt trợ lý AI, nhấn mạnh cơ chế tiết kiệm lượt (FAQ/cache trước khi gọi model). */
export function AiSettings() {
  const t = useTranslations('settings.ai');
  const settings = useSettingsStore((state) => state.settings);
  const updateAi = useSettingsStore((state) => state.updateAi);

  const { data: quota } = useQuery({
    queryKey: ['ai', 'quota'],
    queryFn: () => aiService.getQuota(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const { data: config } = useQuery({
    queryKey: ['ai', 'config'],
    queryFn: () => aiService.getConfig(),
    staleTime: QUERY_STALE_TIME.static,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <CardDescription>{t('preferCachedHint')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {quota ? (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <QuotaMeter quota={quota} />
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-primary/15 pt-3 text-center text-xs">
              <span className="flex flex-col items-center gap-0.5 text-success">
                <Leaf className="size-3.5" aria-hidden="true" />
                FAQ {quota.freeChannelsAvailable.faq}
              </span>
              <span className="flex flex-col items-center gap-0.5 text-info">
                <Database className="size-3.5" aria-hidden="true" />
                Cache {quota.freeChannelsAvailable.cache}
              </span>
              <span className="flex flex-col items-center gap-0.5 text-violet">
                <Zap className="size-3.5" aria-hidden="true" />
                Diễn đàn {quota.freeChannelsAvailable.forum}
              </span>
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="ai-mode">{t('defaultMode')}</Label>
            <Select
              value={settings.ai.defaultMode}
              onValueChange={(value) => updateAi({ defaultMode: value as AppSettings['ai']['defaultMode'] })}
            >
              <SelectTrigger id="ai-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {mode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="ai-scope">{t('defaultScope')}</Label>
            <Select
              value={settings.ai.defaultScope}
              onValueChange={(value) => updateAi({ defaultScope: value as AppSettings['ai']['defaultScope'] })}
            >
              <SelectTrigger id="ai-scope">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCOPES.map((scope) => (
                  <SelectItem key={scope} value={scope}>
                    {scope}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 p-3">
          <div className="space-y-0.5">
            <Label htmlFor="prefer-cached">{t('preferCached')}</Label>
            <p className="text-xs text-muted-foreground">{t('preferCachedHint')}</p>
          </div>
          <Switch
            id="prefer-cached"
            checked={settings.ai.preferCached}
            onCheckedChange={(checked) => updateAi({ preferCached: checked })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 p-3">
          <div className="space-y-0.5">
            <Label htmlFor="origin-badges">{t('showOriginBadges')}</Label>
            <p className="text-xs text-muted-foreground">{t('showOriginBadgesHint')}</p>
          </div>
          <Switch
            id="origin-badges"
            checked={settings.ai.showOriginBadges}
            onCheckedChange={(checked) => updateAi({ showOriginBadges: checked })}
          />
        </div>

        {/* ---------- Mốc 3: cách AI trả lời và tiết kiệm lượt ---------- */}
        <div className="space-y-3">
          <p className="text-sm font-medium">{t('answerBehaviour')}</p>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="stream-responses">{t('streamResponses')}</Label>
              <p className="text-xs text-muted-foreground">{t('streamResponsesHint')}</p>
            </div>
            <Switch
              id="stream-responses"
              checked={settings.ai.streamResponses}
              onCheckedChange={(checked) => updateAi({ streamResponses: checked })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="suggest-before-send">{t('suggestBeforeSend')}</Label>
              <p className="text-xs text-muted-foreground">{t('suggestBeforeSendHint')}</p>
            </div>
            <Switch
              id="suggest-before-send"
              checked={settings.ai.suggestBeforeSend}
              onCheckedChange={(checked) => updateAi({ suggestBeforeSend: checked })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="prefer-free-channels">{t('preferFreeChannels')}</Label>
              <p className="text-xs text-muted-foreground">{t('preferFreeChannelsHint')}</p>
            </div>
            <Switch
              id="prefer-free-channels"
              checked={settings.ai.preferFreeChannels}
              onCheckedChange={(checked) => updateAi({ preferFreeChannels: checked })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="ai-input-limit">{t('inputLimit')}</Label>
              <p className="text-xs text-muted-foreground">
                {t('inputLimitHint', { current: settings.ai.inputLimit, max: config?.maxInputCharacters ?? 1500 })}
              </p>
            </div>
            <Input
              id="ai-input-limit"
              type="number"
              min={200}
              max={2000}
              step={100}
              value={settings.ai.inputLimit}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) updateAi({ inputLimit: Math.min(2000, Math.max(200, next)) });
              }}
              className="h-8 w-24 text-xs"
            />
          </div>
        </div>

        {config ? (
          <div className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Gauge className="size-4 text-primary" aria-hidden="true" />
              {t('pipelineTitle')}
            </p>
            <p className="text-xs text-muted-foreground">{t('pipelineHint')}</p>
            <dl className="grid gap-1 text-xs sm:grid-cols-2">
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('thresholds.faq')}</dt>
                <dd className="tabular-nums">{config.faqSimilarityThreshold}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('thresholds.cache')}</dt>
                <dd className="tabular-nums">{config.cacheSimilarityThreshold}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('thresholds.forum')}</dt>
                <dd className="tabular-nums">{config.forumSimilarityThreshold}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('thresholds.retrieval')}</dt>
                <dd className="tabular-nums">{config.documentRetrievalThreshold}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('thresholds.smallModel')}</dt>
                <dd className="truncate font-mono">{config.models.small}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('thresholds.strongModel')}</dt>
                <dd className="truncate font-mono">{config.models.strong}</dd>
              </div>
            </dl>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
