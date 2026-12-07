'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Gift, Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Icon } from '@/components/common/icon';
import { gamificationService } from '@/services';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import type { Quest, QuestBoard } from '@/types';

function QuestRow({ quest, onClaim, claiming }: { quest: Quest; onClaim: (id: string) => void; claiming: boolean }) {
  const t = useTranslations('dashboard.quests');
  const percent = quest.target > 0 ? Math.min(100, Math.round((quest.current / quest.target) * 100)) : 0;

  return (
    <li className="rounded-xl border border-border/70 p-3">
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon name={quest.icon} className="size-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm font-medium leading-snug">{quest.title}</p>
          <p className="text-xs text-muted-foreground">{quest.description}</p>
          <div className="flex items-center gap-2">
            <Progress value={percent} className="h-1.5 flex-1" />
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {quest.current}/{quest.target}
            </span>
          </div>
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 pl-11">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet">
          <Trophy className="size-3" aria-hidden="true" />
          {t('reward', { xp: quest.xpReward })}
          {quest.quotaReward > 0 ? <span className="text-muted-foreground">· +{quest.quotaReward} AI</span> : null}
        </span>
        {quest.claimed ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {t('claimed')}
          </span>
        ) : (
          <Button
            size="sm"
            variant={quest.completed ? 'default' : 'outline'}
            className="h-7 gap-1 px-2 text-xs"
            disabled={!quest.completed || claiming}
            onClick={() => onClaim(quest.id)}
          >
            <Gift className="size-3" aria-hidden="true" />
            {t('claim')}
          </Button>
        )}
      </div>
    </li>
  );
}

/** Nhiệm vụ hàng ngày / hàng tuần kèm phần thưởng XP và lượt AI. */
export function QuestsCard({ questBoard }: { questBoard: QuestBoard }) {
  const t = useTranslations('dashboard.quests');
  const queryClient = useQueryClient();

  const claim = useMutation({
    mutationFn: (questId: string) => gamificationService.claimQuest(questId),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['gamification', 'rewards'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'summary'] });
      toast.success(t('reward', { xp: result.xpEarned }), {
        description: result.quotaEarned > 0 ? `+${result.quotaEarned} AI` : undefined,
      });
    },
    onError: () => toast.error(t('claim')),
  });

  const renderList = (quests?: Quest[]) => {
    const list = quests ?? [];
    if (list.length === 0) {
      return (
        <p className="py-6 text-center text-xs text-muted-foreground">
          {t('empty')}
        </p>
      );
    }
    return (
      <ul className="space-y-2">
        {list.map((quest) => (
          <QuestRow key={quest.id} quest={quest} onClaim={(id) => claim.mutate(id)} claiming={claim.isPending} />
        ))}
      </ul>
    );
  };

  const dailyQuests = questBoard?.daily ?? (questBoard as any)?.quests ?? [];
  const weeklyQuests = questBoard?.weekly ?? [];
  const dailyDone = questBoard?.dailyCompleted ?? dailyQuests.filter((q: Quest) => q.completed).length;
  const dailyTotal = questBoard?.dailyTotal ?? dailyQuests.length;
  const weeklyDone = questBoard?.weeklyCompleted ?? weeklyQuests.filter((q: Quest) => q.completed).length;
  const weeklyTotal = questBoard?.weeklyTotal ?? weeklyQuests.length;

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <span className="text-xs text-muted-foreground">
          {dailyDone}/{dailyTotal} · {weeklyDone}/{weeklyTotal}
        </span>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="daily">
          <TabsList className="grid h-9 w-full grid-cols-2">
            <TabsTrigger value="daily" className="text-xs">
              {t('daily')}
              <span className={cn('ml-1 rounded bg-muted px-1 text-[10px] tabular-nums text-muted-foreground')}>
                {dailyDone}/{dailyTotal}
              </span>
            </TabsTrigger>
            <TabsTrigger value="weekly" className="text-xs">
              {t('weekly')}
              <span className={cn('ml-1 rounded bg-muted px-1 text-[10px] tabular-nums text-muted-foreground')}>
                {weeklyDone}/{weeklyTotal}
              </span>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="daily" className="mt-3">
            {renderList(dailyQuests)}
          </TabsContent>
          <TabsContent value="weekly" className="mt-3">
            {renderList(weeklyQuests)}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
