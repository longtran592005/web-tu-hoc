'use client';

import type { ReactNode } from 'react';
import { BrainCircuit, Database, LineChart, Sparkles, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { env } from '@/lib/env';
import { Logo } from '@/components/common/logo';
import { LocaleSwitcher } from '@/components/layout/locale-switcher';
import { ThemeSwitcher } from '@/components/layout/theme-switcher';
import { Card, CardContent } from '@/components/ui/card';

const HIGHLIGHTS = [
  { icon: Sparkles, titleKey: 'auth.login.title', descKey: 'common.tagline' },
  { icon: LineChart, titleKey: 'dashboard.studyTime.title', descKey: 'dashboard.heatmap.title' },
  { icon: Database, titleKey: 'ai.savingTip.title', descKey: 'ai.cost.tooltip' },
] as const;

/**
 * Khung chung cho các trang xác thực: cột giới thiệu thương hiệu (ẩn trên mobile)
 * và cột nội dung chứa form.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useTranslations();

  return (
    <div className="relative grid min-h-screen lg:grid-cols-2">
      {/* Cột thương hiệu */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-primary via-primary to-violet p-10 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="surface-grid pointer-events-none absolute inset-0 opacity-20" aria-hidden="true" />
        <div className="relative">
          <span className="inline-flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-xl bg-white/15 backdrop-blur">
              <BrainCircuit className="size-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight">AI Learning Hub</span>
          </span>
        </div>

        <div className="relative space-y-6">
          <div className="space-y-3">
            <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
              {t('common.tagline')}
            </h2>
            <p className="max-w-md text-sm text-primary-foreground/80">{t('school.fullName')}</p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item.titleKey} className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur">
                <item.icon className="mb-2 size-4" aria-hidden="true" />
                <p className="text-xs font-medium leading-snug">{t(item.titleKey)}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-primary-foreground/70">
          Đồ án tốt nghiệp · {t('school.faculty')} · Next.js 14 · {new Date().getFullYear()}
        </p>
      </div>

      {/* Cột form */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/login" aria-label="AI Learning Hub" className="lg:invisible">
            <Logo />
          </Link>
          <div className="flex items-center gap-1">
            <LocaleSwitcher />
            <ThemeSwitcher />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-1.5 text-center">
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
            </div>

            <Card className="shadow-soft">
              <CardContent className="p-6">{children}</CardContent>
            </Card>

            {footer ? <div className="text-center text-sm text-muted-foreground">{footer}</div> : null}

            {env.useMock ? (
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                {t('roles.demoMode')} · {t('roles.switchRoleHint')}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
