'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { personalizationService } from '@/services/personalization.service';

const TYPE_LABEL: Record<string, string> = {
  dynamic_skip: 'Đề xuất bỏ qua động',
  insert_prerequisite: 'Đề xuất ôn tiên quyết',
  deadline_shift: 'Đề xuất dời lịch',
};

export function LivingRoadmapBanner({ enrollmentId }: { enrollmentId?: string }) {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['personalization', 'roadmap-proposals', enrollmentId],
    queryFn: () => personalizationService.getRoadmapProposals(enrollmentId!),
    enabled: Boolean(enrollmentId),
    staleTime: 60_000,
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'applied' | 'rejected' }) =>
      personalizationService.respondRoadmapProposal(id, decision),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['personalization', 'roadmap-proposals', enrollmentId] });
      queryClient.invalidateQueries({ queryKey: ['curriculum'] });
      toast.success(
        vars.decision === 'applied'
          ? 'Đã áp dụng đề xuất thích ứng vào lộ trình.'
          : 'Đã giữ nguyên lộ trình hiện tại (đã ghi nhận phản hồi).',
      );
    },
    onError: () => toast.error('Không thể cập nhật đề xuất lộ trình.'),
  });

  const proposals = data?.proposals ?? [];
  if (proposals.length === 0) return null;

  return (
    <div className="space-y-2 mb-4">
      {proposals.map((p) => (
        <Card key={p.id} className="border-primary/30 bg-primary/[0.03]">
          <CardContent className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <Badge variant="outline" className="text-[10px] gap-1">
                <RefreshCw className="h-3 w-3" /> {TYPE_LABEL[p.adaptationType] ?? 'Lộ trình sống'}
              </Badge>
              <p className="text-xs text-foreground">{p.reasonText}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1"
                disabled={respondMutation.isPending}
                onClick={() => respondMutation.mutate({ id: p.id, decision: 'rejected' })}
              >
                <X className="h-3.5 w-3.5" /> Từ chối
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs gap-1"
                disabled={respondMutation.isPending}
                onClick={() => respondMutation.mutate({ id: p.id, decision: 'applied' })}
              >
                <Check className="h-3.5 w-3.5" /> Chấp nhận
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
