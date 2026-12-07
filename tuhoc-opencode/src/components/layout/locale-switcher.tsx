'use client';

import { Languages } from 'lucide-react';
import { useLocale } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@/lib/constants';
import { useSettingsStore } from '@/stores/settings.store';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Nhãn hiển thị của từng ngôn ngữ (hiển thị bằng chính ngôn ngữ đó) */
const LOCALE_LABELS: Record<SupportedLocale, string> = {
  vi: 'Tiếng Việt',
  en: 'English',
};

/**
 * Chuyển ngôn ngữ giao diện. Điều hướng sang cùng đường dẫn với tiền tố locale mới
 * để giữ nguyên ngữ cảnh trang (`localePrefix: 'always'`).
 */
export function LocaleSwitcher() {
  const locale = useLocale() as SupportedLocale;
  const router = useRouter();
  const pathname = usePathname();
  const updateSettings = useSettingsStore((state) => state.update);

  const change = (next: string) => {
    const target = next as SupportedLocale;
    updateSettings({ locale: target });
    router.replace(pathname, { locale: target });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Ngôn ngữ / Language">
          <Languages className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Ngôn ngữ / Language</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={locale} onValueChange={change}>
          {SUPPORTED_LOCALES.map((item) => (
            <DropdownMenuRadioItem key={item} value={item}>
              <span className="mr-2 text-base leading-none" aria-hidden="true">
                {item === 'vi' ? '🇻🇳' : '🇬🇧'}
              </span>
              {LOCALE_LABELS[item]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
