'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, HelpCircle, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';

import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { personalizationService } from '@/services/personalization.service';

export function NextBestActionsCard() {
  const queryClient = useQueryClient();
  const [expandedWhyId, setExpandedWhyId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['personalization', 'next-actions'],
    queryFn: () => personalizationService.getNextActions(),
    staleTime: 60_000,
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'accepted' | 'dismissed' }) =>
      personalizationService.respondRecommendation(id, decision),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['personalization', 'next-actions'] });
      if (vars.decision === 'dismissed') {
        toast.success('Đã ẩn gợi ý — hệ thống sẽ ghi nhận phản hồi của bạn.');
      }
    },
    onError: () => toast.error('Không thể cập nhật phản hồi gợi ý.'),
  });

  const actions = data?.actions ?? [];
  if (isLoading || actions.length === 0) return null;

  return (
    <Card className="border-primary/25 bg-primary/[0.02]">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          Việc nên làm tiếp theo (cá nhân hóa)
        </CardTitle>
        <CardDescription className="text-xs">
          Xếp hạng minh bạch theo mức nắm vững (BKT), tầm quan trọng tiên quyết, độ gấp và vùng vừa sức.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {actions.map((item) => {
          const showWhy = expandedWhyId === item.id;
          return (
            <div key={item.id} className="rounded-xl border bg-card p-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="font-medium text-sm">{item.title}</div>
                  <p className="text-xs text-muted-foreground">{item.reasonText}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs gap-1"
                    onClick={() => setExpandedWhyId(showWhy ? null : item.id)}
                  >
                    <HelpCircle className="h-3.5 w-3.5" /> Tại sao?
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground"
                    title="Bỏ qua gợi ý này"
                    onClick={() => respondMutation.mutate({ id: item.id, decision: 'dismissed' })}
                    disabled={respondMutation.isPending}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                  <Button asChild size="sm" className="h-7 text-xs gap-1">
                    <Link
                      href={item.href}
                      onClick={() => respondMutation.mutate({ id: item.id, decision: 'accepted' })}
                    >
                      Bắt đầu <ArrowRight className="h-3 w-3" />
                    </Link>
                  </Button>
                </div>
              </div>
              {showWhy && (
                <div className="flex flex-wrap gap-2 pt-1 border-t text-[11px]">
                  <Badge variant="outline">Yếu: {Math.round(item.reasonFactors.weakness * 100)}%</Badge>
                  <Badge variant="outline">Quan trọng: {Math.round(item.reasonFactors.importance * 100)}%</Badge>
                  <Badge variant="outline">Độ gấp: {Math.round(item.reasonFactors.urgency * 100)}%</Badge>
                  <Badge variant="outline">Vừa sức (ZPD): {Math.round(item.reasonFactors.zpdFit * 100)}%</Badge>
                  <Badge variant="secondary" className="gap-1">
                    <Check className="h-3 w-3" /> Điểm ưu tiên: {item.priorityScore.toFixed(2)}
                  </Badge>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
