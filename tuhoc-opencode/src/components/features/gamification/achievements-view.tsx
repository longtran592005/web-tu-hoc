'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flame, Gift, Shield, Star, Trophy, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { env } from '@/lib/env';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { gamificationService } from '@/services';
import { notifyHeaderStatsChanged } from '@/hooks/use-header-stats';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/common/empty-state';
import { Icon } from '@/components/common/icon';
import { PageHeader } from '@/components/common/page-header';
import { UnderDevelopment } from '@/components/common/under-development';
import type { Leaderboard, LeaderboardEntry, LeaderboardScope, Quest, UserBadge } from '@/types';

/**
 * **Trang thành tích & XP** (mốc 6, mục 1).
 *
 * Bốn khối:
 *  - Tổng quan cấp độ + streak (chạy theo giờ Việt Nam, cảnh báo rủi ro);
 *  - Nhiệm vụ hôm nay / tuần (claim đúng một lần — nhận lần hai là lỗi 409);
 *  - Bộ sưu tập huy hiệu;
 *  - Bảng xếp hạng DH12–DH15: **chỉ sinh viên** (giảng viên không có XP nên không
 *    vào bảng), có chế độ **ẩn danh** áp dụng cho cả lớp.
 *
 * Dữ liệu đọc qua `gamificationService` — theo tài khoản đăng nhập: tài khoản A
 * không bao giờ thấy XP/huy hiệu của B (chứng minh bằng test UI riêng).
 */

const SCOPES: LeaderboardScope[] = ['class', 'cohort', 'weekly'];
const PERIOD_OPTIONS: Array<{ value: Leaderboard['period']; labelKey: string }> = [
  { value: 'week', labelKey: 'week' },
  { value: 'month', labelKey: 'month' },
  { value: 'semester', labelKey: 'semester' },
  { value: 'all-time', labelKey: 'allTime' },
];

function rankIcon(rank: number): string | null {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return null;
}

export function AchievementsView() {
  const t = useTranslations('gamification');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();

  const rewards = useQuery({
    queryKey: ['gamification', 'rewards'],
    queryFn: () => gamificationService.getRewards(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const quests = useQuery({
    queryKey: ['gamification', 'quests'],
    queryFn: () => gamificationService.getQuests(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const levels = useQuery({
    queryKey: ['gamification', 'levels'],
    queryFn: () => gamificationService.getLevels(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const [scope, setScope] = useState<LeaderboardScope>('class');
  const [period, setPeriod] = useState<Leaderboard['period']>('all-time');
  const leaderboard = useQuery({
    queryKey: ['gamification', 'leaderboard', scope, period],
    queryFn: () => gamificationService.getLeaderboard(scope, period),
    staleTime: QUERY_STALE_TIME.short,
  });

  const [ledgerType, setLedgerType] = useState<string>('all');
  const [ledgerPage, setLedgerPage] = useState<number>(1);
  const { query: ledgerSearch, setQuery: setLedgerSearch, debouncedQuery: debouncedLedgerSearch } = useDebouncedSearch({
    paramName: 'lq',
    delayMs: 250,
    syncUrl: false,
    onDebouncedChange: () => setLedgerPage(1),
  });
  const ledgerQuery = useQuery({
    queryKey: ['gamification', 'ledger', ledgerType, debouncedLedgerSearch, ledgerPage],
    queryFn: () =>
      gamificationService.getLedger
        ? gamificationService.getLedger({
            eventType: ledgerType !== 'all' ? ledgerType : undefined,
            search: debouncedLedgerSearch.trim() || undefined,
            page: ledgerPage,
            pageSize: 8,
          })
        : Promise.resolve({ items: [], total: 0, page: 1, pageSize: 8, totalPages: 1 }),
    staleTime: QUERY_STALE_TIME.short,
  });

  const claim = useMutation({
    mutationFn: (questId: string) => gamificationService.claimQuest(questId),
    onSuccess: (result) => {
      toast.success(t('quest.claimed', { xp: result.xpEarned }), {
        description: result.newLevel ? t('quest.levelUp', { level: result.newLevel }) : undefined,
      });
      void queryClient.invalidateQueries({ queryKey: ['gamification'] });
      notifyHeaderStatsChanged(queryClient);
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('quest.claimFailed');
      toast.error(message);
    },
  });

  const setAnonymous = useMutation({
    mutationFn: (value: boolean) => gamificationService.setLeaderboardAnonymous(value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['gamification', 'leaderboard'] });
    },
  });

  if (rewards.isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <PageHeader title={t('title')} description={t('subtitle')} />
        <Skeleton className="h-40 rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <Skeleton key={index} className="h-64 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const data = rewards.data;
  const progress = data?.progress;
  const streak = data?.streak;
  const recentXpEvents = data?.recentXpEvents ?? [];
  const antiAbuseRules = data?.antiAbuseRules ?? [];

  const nextLevel = levels.data?.find((definition) => definition.level === (progress?.level ?? 1) + 1);

  // DATA-1: backend thật trả badgeCollection {badges,totalBadges,totalEarned};
  // mock trả {earned,inProgress,locked}. Chuẩn hoá danh sách huy hiệu đã đạt.
  const badgeEarned: UserBadge[] =
    data?.badgeCollection.earned ?? (data?.badgeCollection as { badges?: UserBadge[] } | undefined)?.badges ?? [];

  /* Top-10 bảng xếp hạng + dòng "hạng của bạn" nếu người xem chưa vào top */
  // DATA-1: backend thật trả mảng entries trực tiếp (item có `isMe`); mock trả
  // Leaderboard {entries, currentUserEntry}. Chuẩn hoá về một shape duy nhất.
  const lbEntries: LeaderboardEntry[] = Array.isArray(leaderboard.data)
    ? (leaderboard.data as unknown as LeaderboardEntry[])
    : leaderboard.data?.entries ?? [];
  const lbSelf: LeaderboardEntry | undefined = Array.isArray(leaderboard.data)
    ? (leaderboard.data as unknown as LeaderboardEntry[]).find((entry) => entry.isMe)
    : leaderboard.data?.currentUserEntry;
  const topEntries = lbEntries.slice(0, 10);
  const selfInTop = topEntries.some((entry) => entry.isCurrentUser || entry.isMe);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <PageHeader title={t('title')} description={t('subtitle')} />

      {/* ============================ TỔNG QUAN ============================ */}
      <Card>
        <CardContent className="grid gap-6 py-6 sm:grid-cols-[1fr_auto]">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Star className="size-7 fill-current" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p data-testid="achievements-xp" className="text-2xl font-semibold">
                  {formatNumber(progress?.xp ?? 0)} <span className="text-sm font-normal text-muted-foreground">XP</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {t('level.line', { level: progress?.level ?? 1, name: progress?.levelName ?? '' })}
                </p>
              </div>
            </div>
            <div className="space-y-1">
              <Progress
                value={progress?.progressPercent ?? 0}
                className="h-2.5"
                aria-label={t('level.progressAria', { percent: progress?.progressPercent ?? 0 })}
              />
              <p className="text-xs text-muted-foreground">
                {nextLevel ? t('level.toNext', { xp: nextLevel.minXp - (progress?.xp ?? 0) }) : t('level.maxLevel')}
              </p>
            </div>
          </div>

          {/* Streak — hàng tuần theo giờ Việt Nam */}
          <div className="space-y-3 sm:min-w-64">
            <div className="flex items-center gap-2">
              <Flame className={cn('size-5', streak?.atRisk ? 'text-destructive' : 'text-warning')} aria-hidden="true" />
              <p data-testid="achievements-streak" className="text-lg font-semibold">{streak?.current ?? 0}</p>
              <span className="text-sm text-muted-foreground">{t('streak.days')}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {streak?.atRisk ? t('streak.atRisk') : `+${formatNumber(streak?.todayMinutes ?? 0)} ${t('streak.minutes')}`}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              {(streak?.weekMap ?? []).map((day) => (
                <div
                  key={day.date}
                  title={formatDateTime(day.date)}
                  className={cn(
                    'grid size-8 place-items-center rounded-full border text-[10px] font-medium',
                    day.studied ? 'border-primary/50 bg-primary/15 text-primary' : 'bg-muted/60 text-muted-foreground',
                  )}
                >
                  {day.minutes > 0 ? `${day.minutes}` : '·'}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {t('streak.longest', { days: streak?.longest ?? 0 })} · {t('streak.frozen', { count: streak?.freezeAvailable ?? 0 })}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* ============================ NHIỆM VỤ + BẢNG XẾP HẠNG ============================ */}
      <div className="grid gap-4 lg:grid-cols-2">
        {(['daily', 'weekly'] as const).map((periodKey) => (
          <Card key={periodKey}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Gift className="size-4 text-primary" aria-hidden="true" />
                {periodKey === 'daily' ? t('quest.daily') : t('quest.weekly')}
                <Badge variant="outline" className="ml-auto">
                  {periodKey === 'daily'
                    ? `${quests.data?.dailyCompleted ?? 0}/${quests.data?.dailyTotal ?? 0}`
                    : `${quests.data?.weeklyCompleted ?? 0}/${quests.data?.weeklyTotal ?? 0}`}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!quests.data ? (
                <UnderDevelopment
                  featureName={periodKey === 'daily' ? t('quest.daily') : t('quest.weekly')}
                  description={tCommon('underDevelopmentFeatureDesc', {
                    feature: periodKey === 'daily' ? t('quest.daily') : t('quest.weekly'),
                  })}
                />
              ) : (quests.data[periodKey] ?? []).length === 0 ? (
                <EmptyState title={t('quest.empty')} icon={<Gift className="size-5" />} className="border-0 bg-transparent py-4" />
              ) : (
                (quests.data[periodKey] ?? []).map((quest) => (
                  <QuestRow
                    key={quest.id}
                    quest={quest}
                    claimPending={claim.isPending}
                    onClaim={() => claim.mutate(quest.id)}
                  />
                ))
              )}
            </CardContent>
          </Card>
        ))}

        {/* --------- Bảng xếp hạng (rameses: KHÔNG có giảng viên) --------- */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-primary" aria-hidden="true" />
              {t('leaderboard.title')}
            </CardTitle>
            <p className="text-xs text-muted-foreground">{t('leaderboard.hint')}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Tabs value={scope} onValueChange={(value) => setScope(value as LeaderboardScope)}>
                <TabsList>
                  {SCOPES.map((item) => (
                    <TabsTrigger key={item} value={item}>
                      {t(`leaderboard.scope.${item}`)}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <Select value={period} onValueChange={(value) => setPeriod(value as Leaderboard['period'])}>
                <SelectTrigger className="w-44" aria-label={t('leaderboard.period')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERIOD_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {t(`leaderboard.periods.${option.labelKey}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="ml-auto flex items-center gap-2">
                <Switch
                  id="leaderboard-anonymous"
                  checked={leaderboard.data?.myAnonymous ?? false}
                  onCheckedChange={(checked) => setAnonymous.mutate(checked)}
                  aria-label={t('leaderboard.anonymous')}
                />
                <Label htmlFor="leaderboard-anonymous" className="text-xs">{t('leaderboard.anonymous')}</Label>
              </div>
            </div>

            {leaderboard.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-12" />
                ))}
              </div>
            ) : lbEntries.length === 0 ? (
              <EmptyState title={t('leaderboard.empty')} icon={<Users className="size-5" />} className="border-0 bg-transparent py-6" />
            ) : (
              <div className="space-y-2">
                {topEntries.map((entry) => (
                  <LeaderboardRow key={entry.userId} entry={entry} className="border border-border" />
                ))}
                {!selfInTop && lbSelf ? (
                  <div className="space-y-1 pt-2">
                    <p className="text-center text-xs text-muted-foreground">{t('leaderboard.yourRank')}</p>
                    <LeaderboardRow entry={lbSelf} className="border border-primary/30" />
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ============================ HUY HIỆU ============================ */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Trophy className="size-4 text-primary" aria-hidden="true" />
            {t('badges.title')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {badgeEarned.length === 0 ? (
            <EmptyState title={t('badges.empty')} icon={<Trophy className="size-5" />} className="border-0 bg-transparent py-6" />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {badgeEarned.map((userBadge, index) => (
                <div key={userBadge.badge.code} className="space-y-1 rounded-xl border border-border bg-muted/30 p-3 text-center">
                  <Icon name={userBadge.badge.icon} className="mx-auto size-6 text-primary" />
                  <p className="truncate text-xs font-medium">{userBadge.badge.name}</p>
                  <p className="line-clamp-2 text-[11px] text-muted-foreground">{userBadge.badge.description}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ============================ LỊCH SỬ XP (SỔ CÁI) + CÁCH TÍNH ĐIỂM ============================ */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2 space-y-2">
            <CardTitle className="text-base">{t('xpFeed.title')} (Sổ cái)</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Input
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Tìm hoạt động..."
                aria-label="Tìm hoạt động trong sổ cái"
                className="h-8 flex-1 min-w-[140px] text-xs"
              />
              <Select
                value={ledgerType}
                onValueChange={(v) => {
                  setLedgerType(v);
                  setLedgerPage(1);
                }}
              >
                <SelectTrigger className="h-8 w-40 text-xs" aria-label="Lọc loại sự kiện XP">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả sự kiện</SelectItem>
                  <SelectItem value="code_accepted">Luyện code</SelectItem>
                  <SelectItem value="quiz_attempt">Trắc nghiệm</SelectItem>
                  <SelectItem value="review_flashcard">Flashcard</SelectItem>
                  <SelectItem value="quest_completed">Nhiệm vụ</SelectItem>
                  <SelectItem value="badge_unlocked">Huy hiệu</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {((ledgerQuery.data?.items?.length ?? 0) > 0 ? ledgerQuery.data!.items : []).length > 0 ? (
              <>
                <ul className="space-y-1.5">
                  {ledgerQuery.data!.items.map((entry) => (
                    <li key={entry.id} className="flex items-center gap-2 text-sm">
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {entry.eventType}
                      </Badge>
                      <span className="truncate text-xs">{entry.reason}</span>
                      <span className={cn('ml-auto shrink-0 font-mono text-xs tabular-nums', entry.points >= 0 ? 'text-success' : 'text-destructive')}>
                        {entry.points >= 0 ? `+${entry.points}` : entry.points}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{formatDateTime(entry.createdAt)}</span>
                    </li>
                  ))}
                </ul>
                {ledgerQuery.data!.totalPages > 1 ? (
                  <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                    <span>Trang {ledgerQuery.data!.page}/{ledgerQuery.data!.totalPages} ({ledgerQuery.data!.total} bản ghi)</span>
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={ledgerPage <= 1} onClick={() => setLedgerPage((p) => p - 1)}>Trước</Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={ledgerPage >= ledgerQuery.data!.totalPages} onClick={() => setLedgerPage((p) => p + 1)}>Sau</Button>
                    </div>
                  </div>
                ) : null}
              </>
            ) : recentXpEvents.length === 0 ? (
              <EmptyState title={t('xpFeed.empty')} icon={<Star className="size-5" />} className="border-0 bg-transparent py-6" />
            ) : (
              <ul className="space-y-1.5">
                {recentXpEvents.slice(0, 8).map((event) => (
                  <li key={event.id} className="flex items-center gap-2 text-sm">
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      {t(`xpSource.${event.source}`)}
                    </Badge>
                    <span className="tabular-nums text-muted-foreground">+{event.amount}</span>
                    <span className="ml-auto text-[11px] text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="size-4 text-primary" aria-hidden="true" />
              {t('antiAbuse.title')} & Cách tính điểm
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Luyện code (lần đầu): Dễ +25 XP, Trung bình +50 XP, Khó +100 XP (Chạy thử & nộp lại = 0 XP). Trắc nghiệm +15 XP, Flashcard +5 XP, Tài liệu/Video +20 XP. Chuỗi ngày tính theo múi giờ Việt Nam (UTC+7); cấp độ theo ngưỡng 0 / 100 / 250 / 450 / 700 / 1000+.
            </p>
            <ul className="mt-2 space-y-1.5">
              {antiAbuseRules.map((rule) => (
                <li key={rule.id} className="flex gap-2 text-xs">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  <span>{rule.description}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Dòng nhiệm vụ: hiện tiến độ và nút nhận thưởng khi hoàn thành */
function QuestRow({ quest, onClaim, claimPending }: { quest: Quest; onClaim: () => void; claimPending: boolean }) {
  const t = useTranslations('gamification');

  return (
    <div className="flex items-start gap-3 rounded-xl border border-border px-3 py-2.5" data-quest-id={quest.id}>
      <Icon name={quest.icon} className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{quest.title}</p>
        <p className="line-clamp-1 text-xs text-muted-foreground">{quest.description}</p>
        <div className="mt-1 flex items-center gap-2">
          <Progress
            value={Math.min(100, (quest.current / Math.max(1, quest.target)) * 100)}
            className="h-1.5 w-28"
            aria-label={t('quest.progressAria', { current: quest.current, target: quest.target })}
          />
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {quest.current}/{quest.target} {quest.unit}
          </span>
        </div>
      </div>
      <Badge variant="outline" className="shrink-0 text-[10px]">+{quest.xpReward} XP</Badge>
      {quest.claimed ? (
        <Badge variant="outline" className="shrink-0 border-success/40 bg-success/10 text-xs text-success-foreground">
          {t('quest.claimedLabel')}
        </Badge>
      ) : quest.completed ? (
        <Button size="sm" className="shrink-0" disabled={claimPending} onClick={onClaim}>
          {t('quest.claim')}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Dòng bảng xếp hạng: đang bật ẩn danh ⇒ tên hiện dạng `{initials}***` mà lớp
 * đã bật; bản ghi của chính người dùng luôn hiển thị rõ. Giảng viên không bao
 * giờ xuất hiện ở đây (`buildLeaderboard` đã lọc).
 */
function LeaderboardRow({ entry, className }: { entry: LeaderboardEntry; className?: string }) {
  const t = useTranslations('gamification');

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl px-3 py-2.5',
        entry.isCurrentUser && 'border border-primary/40 bg-primary/5',
        className,
      )}
      data-leaderboard-row={entry.anonymous ? 'anonymous' : 'named'}
      data-testid={`leaderboard-row-${entry.userId}`}
    >
      <span className={cn('grid size-9 w-9 shrink-0 place-items-center rounded-lg font-semibold', entry.rank <= 3 ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
        {rankIcon(entry.rank) ?? entry.rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {entry.anonymous && !entry.isCurrentUser ? t('leaderboard.hiddenName', { initials: entry.fullName.slice(0, 2) + '***' }) : entry.fullName}
          {entry.isCurrentUser ? <span className="ml-1.5 text-xs text-primary">({t('leaderboard.you')})</span> : null}
        </p>
        <p className="text-xs text-muted-foreground">
          {t('leaderboard.entryMeta', { className: entry.className, level: entry.level, badges: entry.badges })}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-mono text-sm font-semibold tabular-nums">{formatNumber(entry.xp)}</p>
        <p className="text-[10px] text-muted-foreground">XP · {entry.streakDays}🔥</p>
      </div>
    </div>
  );
}
