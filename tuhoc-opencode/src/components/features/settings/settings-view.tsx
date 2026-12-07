'use client';

import {
  BellRing,
  DatabaseBackup,
  GraduationCap,
  Palette,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/common/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AiSettings } from './ai-settings';
import { AppearanceSettings } from './appearance-settings';
import { DataSettings } from './data-settings';
import { NotificationSettings } from './notification-settings';
import { SecuritySettings } from './security-settings';
import { StudySettings } from './study-settings';

const TABS = [
  { value: 'appearance', namespace: 'appearance', icon: Palette, Component: AppearanceSettings },
  { value: 'study', namespace: 'study', icon: GraduationCap, Component: StudySettings },
  { value: 'ai', namespace: 'ai', icon: Sparkles, Component: AiSettings },
  { value: 'notifications', namespace: 'notifications', icon: BellRing, Component: NotificationSettings },
  { value: 'security', namespace: 'security', icon: ShieldCheck, Component: SecuritySettings },
  { value: 'data', namespace: 'data', icon: DatabaseBackup, Component: DataSettings },
] as const;

/**
 * Trang cài đặt gồm 6 nhóm: giao diện, học tập, AI, thông báo, bảo mật, dữ liệu.
 * Trên mobile, hàng tab cuộn ngang để không tràn màn hình.
 */
export function SettingsView({ defaultTab = 'appearance' }: { defaultTab?: string }) {
  const t = useTranslations('settings');

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('subtitle')} />

      <Tabs defaultValue={defaultTab} className="space-y-5">
        <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl bg-muted p-1.5">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="shrink-0 gap-1.5 px-3 py-2">
              <tab.icon className="size-4" aria-hidden="true" />
              <span>{t(`${tab.namespace}.title`)}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {TABS.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="space-y-6">
            <tab.Component />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
