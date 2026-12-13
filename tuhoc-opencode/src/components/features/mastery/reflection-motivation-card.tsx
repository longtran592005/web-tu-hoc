'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, BarChart2, MessageSquareText, Users } from 'lucide-react';
import { toast } from 'sonner';

import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { personalizationService } from '@/services/personalization.service';

export function ReflectionMotivationCard() {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');

  const reflectionQuery = useQuery({
    queryKey: ['personalization', 'weekly-reflection'],
    queryFn: () => personalizationService.getWeeklyReflection(),
    staleTime: 60_000,
  });

  const questsQuery = useQuery({
    queryKey: ['personalization', 'daily-quests'],
    queryFn: () => personalizationService.getDailyQuests(),
    staleTime: 60_000,
  });

  const peerQuery = useQuery({
    queryKey: ['personalization', 'peer-benchmark'],
    queryFn: () => personalizationService.getPeerBenchmark(),
    staleTime: 60_000,
  });

  const evalQuery = useQuery({
    queryKey: ['personalization', 'evaluation-summary'],
    queryFn: () => personalizationService.getEvaluationSummary(),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (reflectionQuery.data?.userNote) {
      setNote(reflectionQuery.data.userNote);
    }
  }, [reflectionQuery.data?.userNote]);

  const saveNoteMutation = useMutation({
    mutationFn: () => personalizationService.saveWeeklyReflection(note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalization', 'weekly-reflection'] });
      toast.success('Đã lưu ghi chú phản tư tuần.');
    },
    onError: () => toast.error('Vui lòng nhập nội dung phản tư trước khi lưu.'),
  });

  const quests = questsQuery.data?.quests ?? [];
  const reminder = questsQuery.data?.smartReminder;
  const reflection = reflectionQuery.data;
  const peer = peerQuery.data;
  const evalData = evalQuery.data;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Daily personalized quests (E1, E2) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" />
              Nhiệm vụ cá nhân hóa hôm nay (E1–E2)
            </CardTitle>
            <CardDescription className="text-xs">
              {reminder
                ? `Khung giờ nhắc tối ưu: ~${reminder.recommendedHour}h00 (chu kỳ ${reminder.intervalDays} ngày).`
                : 'Sinh tự động theo khái niệm yếu và mục tiêu tuần của riêng bạn.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {quests.map((q) => (
              <Link
                key={q.id}
                href={q.href}
                className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs hover:border-primary/50 transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="font-medium">{q.title}</div>
                  <div className="text-muted-foreground">{q.reason}</div>
                </div>
                <Badge variant="secondary" className="text-[10px] shrink-0">
                  +{q.xpReward} XP
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Weekly Reflection (D4) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-primary" />
              Phản tư hàng tuần (D4)
            </CardTitle>
            <CardDescription className="text-xs">
              Tuần bắt đầu {reflection?.weekStart ?? '—'} · {reflection?.summary.eventsThisWeek ?? 0} sự kiện · Chính xác {reflection?.summary.accuracyPercent ?? 0}%
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              rows={3}
              placeholder="Tuần này bạn thấy phần nào tiến bộ, phần nào còn vướng? Viết ngắn để điều chỉnh tuần sau..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              size="sm"
              disabled={!note.trim() || saveNoteMutation.isPending}
              onClick={() => saveNoteMutation.mutate()}
            >
              {saveNoteMutation.isPending ? 'Đang lưu...' : 'Lưu phản tư tuần'}
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Anonymous Peer Benchmark (E3) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              So sánh nhóm tương đồng ẩn danh (E3)
            </CardTitle>
            <CardDescription className="text-xs">
              Chỉ hiển thị khi đủ tối thiểu {peer?.minRequired ?? 10} người học cùng giai đoạn để bảo vệ quyền riêng tư.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {peer?.message ?? 'Đang kiểm tra dữ liệu nhóm...'}
          </CardContent>
        </Card>

        {/* Scientific Evaluation Metrics (Wave 6) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-primary" />
              Chỉ số kiểm chứng mô hình (dữ liệu thật)
            </CardTitle>
            <CardDescription className="text-xs">
              Lọc cứng dữ liệu mô phỏng (`is_synthetic = false`) — đo ROC-AUC &amp; Pre/Post thật.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-xs">
            <Badge variant="outline">Quan sát thật: {evalData?.realObservationsCount ?? 0}</Badge>
            <Badge variant="outline">
              ROC-AUC: {evalData?.offlineMetrics.rocAuc !== null && evalData?.offlineMetrics.rocAuc !== undefined ? evalData.offlineMetrics.rocAuc : 'Chưa đủ 2 lớp'}
            </Badge>
            <Badge variant="outline">
              Brier: {evalData?.offlineMetrics.brierScore !== null && evalData?.offlineMetrics.brierScore !== undefined ? evalData.offlineMetrics.brierScore : '—'}
            </Badge>
            <Badge variant="outline">Pre/Post (n={evalData?.prePost.sampleSize ?? 0})</Badge>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
