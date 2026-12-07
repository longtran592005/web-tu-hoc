'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Crown, Flame, Send, ShieldCheck, UserMinus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { groupsService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { EmptyState } from '@/components/common/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { StudyGroup } from '@/types';

/**
 * **Chi tiết nhóm học** (mốc 6, mục 4): thành phần nhóm (thủ lĩnh 👑, hoạt động
 * tuần), thử thách nhóm nếu có và **luồng tin nhắn** — tin nhắn đi qua kiểm
 * duyệt từ bị cấm (`checkContentAllowed`, lỗi "vi phạm quy chế").
 *
 * Vào trang = đánh dấu đã đọc tin nhắn (`markRead`) nên badge Count chuông
 * luôn đúng theo tài khoản hiện tại.
 */

export function GroupDetailView({ groupId }: { groupId: string }) {
  const t = useTranslations('groups.detail');
  const queryClient = useQueryClient();
  const router = useRouter();

  const [draft, setDraft] = useState('');

  const detail = useQuery({
    queryKey: ['groups', 'detail', groupId],
    queryFn: () => groupsService.getDetail(groupId, { markRead: true }),
    staleTime: QUERY_STALE_TIME.short,
  });

  const join = useMutation({
    mutationFn: () => groupsService.join(groupId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success(t('joined'));
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('actionFailed');
      toast.error(message);
    },
  });

  const leave = useMutation({
    mutationFn: () => groupsService.leave(groupId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success(t('left'));
      router.push('/groups');
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('actionFailed');
      toast.error(message);
    },
  });

  const send = useMutation({
    mutationFn: () => groupsService.sendMessage(groupId, draft.trim()),
    onSuccess: () => {
      setDraft('');
      void queryClient.invalidateQueries({ queryKey: ['groups', 'detail', groupId] });
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('sendFailed');
      toast.error(message);
    },
  });

  if (detail.isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const data = detail.data;
  if (!data) {
    return (
      <Card>
        <CardContent className="py-16 text-center">
          <EmptyState title={t('notFound')} icon={<Users className="size-5" />} className="border-0 bg-transparent" />
          <Button variant="outline" className="mt-4" onClick={() => router.back()}>
            {t('goBack')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { group, messages } = data;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 pb-10">
      {/* ------------------------------ Dòng tiêu đề nhóm ------------------------------ */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="size-10 shrink-0 rounded-xl" style={{ backgroundColor: group.colorHex }} aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">{group.name}</h1>
            <p className="text-xs text-muted-foreground">
              <Link href={`/forum?course=${group.courseId}`} className="underline-offset-2 hover:underline">
                {group.courseName}
              </Link>
              {' · '}
              {t('members', { current: group.memberCount, max: group.maxMembers })}
              {' · '}
              {t(`levels.${group.level}`)}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {group.isMember ? (
              <Button size="sm" variant="outline" disabled={leave.isPending} onClick={() => leave.mutate()}>
                <UserMinus className="size-3.5" aria-hidden="true" />
                {t('leave')}
              </Button>
            ) : (
              <Button size="sm" disabled={join.isPending || group.isPending} onClick={() => join.mutate()}>
                {group.isPending ? t('pendingButton') : t('join')}
              </Button>
            )}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{group.description}</p>
      </div>

      {/* ------------------------------ Thử thách nhóm ------------------------------ */}
      {group.challenge ? (
        <Card className="border-violet/30">
          <CardContent className="flex flex-wrap items-center gap-4 py-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet/10 text-violet">
              <Flame className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{group.challenge.title}</p>
              <p className="text-xs text-muted-foreground">
                {t('challengeProgress', { current: group.challenge.current, target: group.challenge.target, unit: group.challenge.unit })}
                {' · '}
                {t('participants', { count: group.challenge.participants })}
                {' · '}
                {t('endsAt', { time: formatRelative(group.challenge.endsAt) })}
              </p>
            </div>
            <Badge variant="outline" className="border-violet/40 text-violet">+{group.challenge.rewardXp} XP</Badge>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        {/* ------------------------- Luồng tin nhắn ------------------------- */}
        <Card className="flex min-h-[30rem] flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              {t('messages')}
              <Badge variant="outline" className="ml-auto font-normal">{t('moderationNote')}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
            <ul className="min-h-[18rem] flex-1 space-y-2.5 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <li className="grid h-full place-items-center text-sm text-muted-foreground">{t('noMessages')}</li>
              ) : (
                messages.map((message) => (
                  <li key={message.id} className="flex items-start gap-2.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground" aria-hidden="true">
                      {message.author.fullName.split(' ').slice(-1)}
                    </span>
                    <div className="min-w-0 flex-1 rounded-xl border border-border bg-muted/30 px-3 py-2">
                      <p className="text-xs">
                        <span className="font-medium">{message.author.fullName}</span>
                        <span className="ml-1.5 text-[10px] text-muted-foreground">{formatRelative(message.createdAt)}</span>
                      </p>
                      <p className="whitespace-pre-line text-sm">{message.content}</p>
                    </div>
                  </li>
                ))
              )}
            </ul>

            {group.isMember ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (draft.trim().length > 0) send.mutate();
                }}
              >
                <Input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={t('composePlaceholder')}
                  maxLength={600}
                  aria-label={t('composePlaceholder')}
                  disabled={send.isPending}
                />
                <Button size="icon" type="submit" disabled={draft.trim().length === 0 || send.isPending} aria-label={t('send')}>
                  <Send className="size-4" aria-hidden="true" />
                </Button>
              </form>
            ) : (
              <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                {t('mustJoin')}
              </p>
            )}
          </CardContent>
        </Card>

        {/* ------------------------- Thành viên ------------------------- */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('membersList')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {group.members.map((member) => (
              <div key={member.id} className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2">
                <span className={cn('size-2 shrink-0 rounded-full', member.online ? 'bg-success-foreground' : 'bg-muted-foreground/40')} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {member.role === 'leader' ? <Crown className="mr-1 inline size-3.5 text-warning-foreground" aria-hidden="true" /> : null}
                    {member.user.fullName}
                    {member.user.role === 'teacher' ? (
                      <Badge variant="outline" className="ml-1.5 border-primary/40 text-primary">GV</Badge>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t('memberStats', { minutes: member.weeklyMinutes, tasks: member.completedTasks })}
                  </p>
                </div>
                {typeof member.matchScore === 'number' ? (
                  <span className="text-[10px] tabular-nums text-violet">{member.matchScore}%</span>
                ) : null}
              </div>
            ))}
            <Separator />
            <p className="text-[11px] text-muted-foreground">
              <CalendarIcon />
              {group.nextSessionAt ? t('nextSession', { time: formatRelative(group.nextSessionAt) }) : t('noSession')}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function CalendarIcon() {
  return <CalendarClock className="mr-1 inline size-3.5" aria-hidden="true" />;
}
