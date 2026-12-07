import { Compass, Home } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';

/**
 * Trang 404 trong phạm vi một ngôn ngữ.
 * Được kết xuất khi `notFound()` bật lên từ layout/trang con của phân đoạn [locale].
 */
export default async function LocaleNotFound() {
  const t = await getTranslations('notFound');

  return (
    <div className="grid min-h-screen place-items-center px-6 py-16">
      <div className="w-full max-w-md space-y-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Compass className="size-7" aria-hidden="true" />
        </span>

        <div className="space-y-2">
          <p className="text-sm font-medium text-primary">404</p>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>

        <Link href="/" className={buttonVariants()}>
          <Home className="size-4" aria-hidden="true" />
          {t('backHome')}
        </Link>
      </div>
    </div>
  );
}
