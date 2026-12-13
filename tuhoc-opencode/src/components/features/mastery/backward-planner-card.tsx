'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  personalizationService,
  type BackwardPlanResultDTO,
} from '@/services/personalization.service';

export function BackwardPlannerCard() {
  const [totalHours, setTotalHours] = useState(40);
  const [weeklyHours, setWeeklyHours] = useState(6);
  const [optionalHours, setOptionalHours] = useState(8);
  const [deadlineDate, setDeadlineDate] = useState(() => {
    const d = new Date(Date.now() + 42 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [plan, setPlan] = useState<BackwardPlanResultDTO | null>(null);

  const planMutation = useMutation({
    mutationFn: () =>
      personalizationService.previewBackwardPlan({
        totalHoursNeeded: totalHours,
        weeklyHours,
        deadlineDate,
        optionalHours,
      }),
    onSuccess: (res) => setPlan(res),
    onError: (err: any) => toast.error(err?.message || 'Không thể lập kế hoạch.'),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-primary" />
          Lập kế hoạch ngược từ hạn chót
        </CardTitle>
        <CardDescription className="text-xs">
          Kiểm tra tính khả thi theo số giờ rảnh/tuần, cảnh báo thiếu giờ và đề xuất phương án điều chỉnh.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label htmlFor="bp-total">Tổng giờ cần</Label>
            <Input
              id="bp-total"
              type="number"
              min={1}
              value={totalHours}
              onChange={(e) => setTotalHours(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="bp-weekly">Giờ / tuần</Label>
            <Input
              id="bp-weekly"
              type="number"
              min={1}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="bp-opt">Giờ tùy chọn</Label>
            <Input
              id="bp-opt"
              type="number"
              min={0}
              value={optionalHours}
              onChange={(e) => setOptionalHours(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="bp-deadline">Hạn chót</Label>
            <Input
              id="bp-deadline"
              type="date"
              value={deadlineDate}
              onChange={(e) => setDeadlineDate(e.target.value)}
            />
          </div>
        </div>
        <Button size="sm" onClick={() => planMutation.mutate()} disabled={planMutation.isPending}>
          {planMutation.isPending ? 'Đang tính...' : 'Tính kế hoạch ngược'}
        </Button>

        {plan && (
          <div className="space-y-3 pt-2 border-t">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {plan.feasible ? (
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1" variant="outline">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Khả thi ({plan.capacityHours}h / {plan.totalHoursNeeded}h)
                </Badge>
              ) : (
                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1" variant="outline">
                  <AlertTriangle className="h-3.5 w-3.5" /> {plan.warning}
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">
                Còn {plan.daysLeft} ngày ({plan.weeksAvailable} tuần) · Cần TB {plan.requiredWeeklyHours}h/tuần
              </span>
            </div>

            {plan.options.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium">Phương án gợi ý:</div>
                <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
                  {plan.options.map((o) => (
                    <li key={o.code}>{o.label}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {plan.schedule.map((w) => (
                <div key={w.weekIndex} className="rounded-lg border p-2 text-center">
                  <div className="text-[11px] font-medium">Tuần {w.weekIndex}</div>
                  <div className="text-sm font-semibold text-primary">{w.plannedHours}h</div>
                  <div className="text-[10px] text-muted-foreground">{w.endDate.slice(5)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
