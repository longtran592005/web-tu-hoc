'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Code2, Layers, ListChecks, Shuffle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  personalizationService,
  type GeneratedVariantDTO,
} from '@/services/personalization.service';

const MODALITY_META: Record<string, { label: string; icon: typeof Layers }> = {
  flashcard: { label: 'Thẻ nhớ', icon: Layers },
  quiz: { label: 'Trắc nghiệm', icon: ListChecks },
  code: { label: 'Bài code', icon: Code2 },
};

export function AdaptivePracticeCard() {
  const [variant, setVariant] = useState<GeneratedVariantDTO | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const reviewQuery = useQuery({
    queryKey: ['personalization', 'interleaved-review'],
    queryFn: () => personalizationService.getInterleavedReview(6),
    staleTime: 60_000,
  });

  const errorQuery = useQuery({
    queryKey: ['personalization', 'error-patterns'],
    queryFn: () => personalizationService.getErrorPatterns(),
    staleTime: 60_000,
  });

  const variantMutation = useMutation({
    mutationFn: (diff: 'easy' | 'medium' | 'hard') => personalizationService.generateVerifiedVariant(diff),
    onSuccess: (res) => {
      setVariant(res);
      setPicked(null);
      toast.success('Đã sinh bài biến thể & tự kiểm chứng đáp án.');
    },
    onError: () => toast.error('Không thể sinh biến thể bài tập.'),
  });

  const reviewItems = reviewQuery.data?.items ?? [];
  const patterns = errorQuery.data?.patterns ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Shuffle className="h-4 w-4 text-primary" />
            Ôn tập trộn thông minh (C3)
          </CardTitle>
          <CardDescription className="text-xs">
            Xen kẽ flashcard, trắc nghiệm và bài code ngắn để tăng khả năng ghi nhớ dài hạn.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {reviewItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có mục nào cần ôn trộn lúc này.</p>
          ) : (
            reviewItems.map((it) => {
              const meta = MODALITY_META[it.modality] ?? MODALITY_META.quiz;
              const Icon = meta.icon;
              return (
                <Link
                  key={`${it.modality}-${it.itemId}`}
                  href={it.href}
                  className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs hover:border-primary/50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate font-medium">{it.title}</span>
                  </div>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    {meta.label}
                  </Badge>
                </Link>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Chẩn đoán lỗi &amp; biến thể tự kiểm chứng (C4–C5)
          </CardTitle>
          <CardDescription className="text-xs">
            Nhận diện mẫu lỗi lặp lại và sinh bài tập tham số hóa đã qua bộ kiểm chứng tự động.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {patterns.length > 0 ? (
            <div className="space-y-2">
              {patterns.slice(0, 3).map((p) => (
                <div key={p.id} className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 font-medium">
                    <span className="flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 text-amber-600" /> {p.label}
                    </span>
                    <Badge variant="outline" className="text-[10px]">×{p.count}</Badge>
                  </div>
                  {p.remediationTip && <p className="text-muted-foreground">{p.remediationTip}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Chưa ghi nhận mẫu lỗi lập trình lặp lại nào.</p>
          )}

          <div className="space-y-2 pt-2 border-t">
            <div className="flex flex-wrap gap-2">
              {(['easy', 'medium', 'hard'] as const).map((diff) => (
                <Button
                  key={diff}
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={variantMutation.isPending}
                  onClick={() => variantMutation.mutate(diff)}
                >
                  Sinh bài ({diff === 'easy' ? 'Dễ' : diff === 'medium' ? 'Vừa' : 'Khó'})
                </Button>
              ))}
            </div>

            {variant && (
              <div className="rounded-lg border p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="secondary" className="text-[10px] gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" /> {variant.verifierStatus}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">Mức: {variant.targetDifficulty}</span>
                </div>
                <p className="font-medium text-foreground">{variant.content.prompt}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {variant.content.options.map((o) => {
                    const isPicked = picked === o.key;
                    const isRight = o.key === variant.content.correctOption;
                    const cls = picked
                      ? isRight
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : isPicked
                          ? 'border-destructive bg-destructive/10'
                          : ''
                      : 'hover:border-primary/50';
                    return (
                      <button
                        key={o.key}
                        type="button"
                        onClick={() => setPicked(o.key)}
                        className={`rounded border px-2 py-1.5 text-left transition-colors ${cls}`}
                      >
                        <span className="font-semibold mr-1">{o.key}.</span> {o.text}
                      </button>
                    );
                  })}
                </div>
                {picked && (
                  <p className="text-muted-foreground pt-1 border-t">
                    {variant.content.explanation}
                  </p>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
