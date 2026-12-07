'use client';

import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { curriculumService } from '@/services/curriculum.service';

export function RoadmapReturnBanner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [marking, setMarking] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  const fromRoadmap = searchParams.get('from') === 'roadmap';
  const enrollmentId = searchParams.get('enrollmentId') || '';
  const weekNo = searchParams.get('weekNo') || '1';
  const itemId = searchParams.get('itemId') || '';

  if (!fromRoadmap) return null;

  const handleReturnToRoadmap = () => {
    router.push(`/roadmap?enrollmentId=${encodeURIComponent(enrollmentId)}&week=${encodeURIComponent(weekNo)}`);
  };

  const handleNextWeek = () => {
    const nextWeek = parseInt(weekNo, 10) + 1;
    router.push(`/roadmap?enrollmentId=${encodeURIComponent(enrollmentId)}&week=${nextWeek}`);
  };

  const handleMarkComplete = async () => {
    if (!itemId) {
      toast.info('Đã hoàn thành nội dung!');
      setIsCompleted(true);
      return;
    }
    setMarking(true);
    try {
      await curriculumService.completeItem(itemId, { status: 'completed' });
      setIsCompleted(true);
      toast.success('Đã ghi nhận hoàn thành mục học vào lộ trình!');
    } catch (err: any) {
      toast.error('Không thể ghi nhận: ' + (err.message || 'Lỗi mạng'));
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="sticky top-0 z-40 bg-card/95 backdrop-blur border-b border-primary/30 px-4 py-2.5 shadow-sm transition-all flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs sm:text-sm">
        <Badge variant="default" className="flex items-center gap-1 bg-primary text-primary-foreground font-semibold">
          <MapPin className="h-3 w-3" /> Lộ trình học
        </Badge>
        <span className="font-medium text-foreground">
          Đang học nội dung thuộc <strong>Tuần {weekNo}</strong>
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={handleReturnToRoadmap}
          className="h-8 text-xs gap-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại lộ trình
        </Button>

        <Button
          size="sm"
          variant={isCompleted ? 'secondary' : 'default'}
          disabled={marking || isCompleted}
          onClick={handleMarkComplete}
          className="h-8 text-xs gap-1"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {isCompleted ? 'Đã hoàn thành' : marking ? 'Đang lưu...' : 'Đánh dấu xong'}
        </Button>

        <Button
          size="sm"
          variant="ghost"
          onClick={handleNextWeek}
          className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground"
        >
          Tuần kế <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
