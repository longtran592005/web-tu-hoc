'use client';

import { useEffect, useRef } from 'react';
import { BookOpenCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useStudySessionStore } from '@/stores/study-session.store';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';

/**
 * Hộp thoại toàn cục "Bạn còn đang học không?" (mục 7).
 *
 * Xuất hiện khi hook theo dõi phát hiện không có tương tác trong thời gian cấu
 * hình. Nếu người dùng không phản hồi trong 60 giây, phiên học được tạm dừng và
 * khoảng thời gian đó KHÔNG được tính vào thời gian học hiệu quả.
 */
export function IdleWarningDialog() {
  const t = useTranslations('study.idle');
  const state = useStudySessionStore((store) => store.state);
  const countdown = useStudySessionStore((store) => store.idleCountdown);
  const setState = useStudySessionStore((store) => store.setState);
  const pause = useStudySessionStore((store) => store.pause);
  const open = state === 'idle-warning';

  // Phát tiếng "bíp" nhẹ và rung tab để người học để ý (không chặn nếu bị từ chối)
  const beepedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      beepedRef.current = false;
      return;
    }
    if (beepedRef.current) return;
    beepedRef.current = true;
    try {
      const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;
      const context = new AudioContextCtor();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 660;
      gain.gain.value = 0.05;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.18);
      void context.close();
    } catch {
      /* Trình duyệt chặn autoplay — bỏ qua */
    }
  }, [open]);

  const total = 60;
  const remaining = countdown ?? total;
  const percent = Math.max(0, Math.min(100, Math.round((remaining / total) * 100)));

  return (
    <Dialog open={open}>
      <DialogContent className="sm:max-w-md" onEscapeKeyDown={(event) => event.preventDefault()} onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpenCheck className="size-5 text-primary" aria-hidden="true" />
            {t('prompt')}
          </DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Progress value={percent} className="h-2" aria-label={t('countdown', { seconds: remaining })} />
          <p className="text-center text-sm font-medium text-muted-foreground" aria-live="polite">
            {t('countdown', { seconds: remaining })}
          </p>
        </div>

        <DialogFooter className="gap-2 sm:justify-end">
          <Button
            variant="outline"
            onClick={() => {
              pause();
            }}
          >
            {t('no')}
          </Button>
          <Button
            onClick={() => {
              setState('active');
            }}
          >
            {t('yes')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
