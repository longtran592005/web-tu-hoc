import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Logo thương hiệu của nền tảng */
export function Logo({ className, showText = true }: { className?: string; showText?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary to-violet text-primary-foreground shadow-soft"
      >
        <Sparkles className="size-5" />
      </span>
      {showText ? (
        <span className="flex flex-col leading-none">
          <span className="text-sm font-semibold tracking-tight">AI Learning Hub</span>
          <span className="text-[11px] text-muted-foreground">Học tập cá nhân hóa</span>
        </span>
      ) : null}
    </span>
  );
}
