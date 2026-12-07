'use client';

import { useTheme } from 'next-themes';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@/lib/constants';
import { useMounted } from '@/hooks/use-mounted';
import { useSettingsStore } from '@/stores/settings.store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

/** Cài đặt giao diện: chế độ màu, ngôn ngữ, cỡ chữ, giảm chuyển động. */
export function AppearanceSettings() {
  const t = useTranslations('settings.appearance');
  const tTheme = useTranslations('theme');
  const tFont = useTranslations('fontScale');
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const locale = useLocale() as SupportedLocale;
  const router = useRouter();
  const pathname = usePathname();
  const settings = useSettingsStore((state) => state.settings);
  const update = useSettingsStore((state) => state.update);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <CardDescription>{t('themeHint')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-2">
          <Label>{t('theme')}</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            value={mounted ? (theme ?? 'system') : 'system'}
            onValueChange={(value) => {
              if (!value) return;
              setTheme(value);
              update({ theme: value as 'light' | 'dark' | 'system' });
            }}
            className="w-full max-w-sm"
          >
            <ToggleGroupItem value="light" className="flex-1">
              {tTheme('light')}
            </ToggleGroupItem>
            <ToggleGroupItem value="dark" className="flex-1">
              {tTheme('dark')}
            </ToggleGroupItem>
            <ToggleGroupItem value="system" className="flex-1">
              {tTheme('system')}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="settings-locale">{t('language')}</Label>
          <Select
            value={locale}
            onValueChange={(value) => {
              update({ locale: value as SupportedLocale });
              router.replace(pathname, { locale: value as SupportedLocale });
            }}
          >
            <SelectTrigger id="settings-locale" className="max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SUPPORTED_LOCALES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item === 'vi' ? 'Tiếng Việt' : 'English'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t('languageHint')}</p>
        </div>

        <div className="grid gap-2">
          <Label>{t('fontScale')}</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            value={settings.fontScale}
            onValueChange={(value) => value && update({ fontScale: value as 'sm' | 'md' | 'lg' })}
            className="w-full max-w-sm"
          >
            {(['sm', 'md', 'lg'] as const).map((scale) => (
              <ToggleGroupItem key={scale} value={scale} className="flex-1">
                {tFont(scale)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="reduced-motion">{t('reducedMotion')}</Label>
            <p className="text-xs text-muted-foreground">{t('reducedMotionHint')}</p>
          </div>
          <Switch
            id="reduced-motion"
            checked={settings.reducedMotion}
            onCheckedChange={(checked) => update({ reducedMotion: checked })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
