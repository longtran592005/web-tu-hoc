'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, Mail, MessageCircle, PlusCircle, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { coursesService, groupsService } from '@/services';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import type { StudyGroup } from '@/types';

/**
 * **Nhóm học tập** (mốc 6, mục 4): lọc theo môn (DH12–DH15), "Nhóm của tôi",
 * tham gia/rời nhóm và **tạo nhóm mới**. Tin nhắn nội bộ nhóm có kiểm duyệt từ
 * bị cấm (tolerate ở mock: lỗi "vi phạm quy chế").
 */

const LEVEL_KEYS: Record<StudyGroup['level'], string> = {
  beginner: 'levels.beginner',
  intermediate: 'levels.intermediate',
  advanced: 'levels.advanced',
  mixed: 'levels.mixed',
};

export function GroupsView() {
  const t = useTranslations('groups');
  const queryClient = useQueryClient();

  const [onlyMine, setOnlyMine] = useState(false);
  const [courseId, setCourseId] = useState<string>('all');
  const [level, setLevel] = useState<StudyGroup['level'] | 'all'>('all');
  const { query: search, setQuery: setSearch, debouncedQuery: debouncedSearch } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
  });
  const [createOpen, setCreateOpen] = useState(false);

  const courses = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const list = useQuery({
    queryKey: ['groups', 'list', onlyMine, courseId, level, debouncedSearch],
    queryFn: () =>
      groupsService.list({
        onlyMine,
        courseId: courseId === 'all' ? undefined : courseId,
        level,
        search: debouncedSearch.trim() || undefined,
      }),
    staleTime: QUERY_STALE_TIME.short,
  });

  const join = useMutation({
    mutationFn: (groupId: string) => groupsService.join(groupId),
    onSuccess: (group) => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success(t('joined', { name: group.name }));
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('actionFailed');
      toast.error(message);
    },
  });

  const leave = useMutation({
    mutationFn: (groupId: string) => groupsService.leave(groupId),
    onSuccess: (group) => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success(t('left', { name: group.name }));
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('actionFailed');
      toast.error(message);
    },
  });

  const groups = list.data?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button className="gap-2" onClick={() => setCreateOpen(true)}>
            <PlusCircle className="size-4" aria-hidden="true" />
            {t('createGroup')}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={onlyMine ? 'mine' : 'all'} onValueChange={(value) => setOnlyMine(value === 'mine')}>
          <TabsList>
            <TabsTrigger value="all">{t('tabs.all')}</TabsTrigger>
            <TabsTrigger value="mine">{t('tabs.mine')}</TabsTrigger>
          </TabsList>
        </Tabs>

        <Select value={courseId} onValueChange={setCourseId}>
          <SelectTrigger className="w-52" aria-label={t('course')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allCourses')}</SelectItem>
            {(courses.data ?? []).map((course) => (
              <SelectItem key={course.id} value={course.id}>{course.shortName}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={level} onValueChange={(value) => setLevel(value as typeof level)}>
          <SelectTrigger className="w-44" aria-label={t('level')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allLevels')}</SelectItem>
            {(Object.keys(LEVEL_KEYS) as StudyGroup['level'][]).map((item) => (
              <SelectItem key={item} value={item}>{t(LEVEL_KEYS[item])}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('searchPlaceholder')}
          className="w-56"
          aria-label={t('searchPlaceholder')}
        />
      </div>

      {list.isLoading ? (
        <ListSkeleton rows={4} />
      ) : groups.length === 0 ? (
        <Card>
          <CardContent className="py-24">
            <EmptyState title={t('empty.title')} description={t('empty.description')} icon={<Users className="size-5" />} className="border-0 bg-transparent" />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((group) => (
            <Card key={group.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col gap-3 py-4">
                <div className="flex items-start gap-3">
                  <span className="mt-1 size-9 shrink-0 rounded-xl" style={{ backgroundColor: group.colorHex }} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/groups/${group.id}`} className="truncate font-semibold underline-offset-2 hover:underline">
                        {group.name}
                      </Link>
                      <Badge variant="secondary" className="font-normal">{group.courseShortName}</Badge>
                      <Badge variant="outline" className="font-normal">{t(LEVEL_KEYS[group.level])}</Badge>
                      {group.visibility === 'private' ? (
                        <Badge variant="outline" className="font-normal">{t('private')}</Badge>
                      ) : null}
                      {group.isPending ? <Badge variant="outline" className="border-primary/40 text-primary">{t('pending')}</Badge> : null}
                    </div>
                    <p className="line-clamp-2 pt-1 text-xs text-muted-foreground">{group.description}</p>
                  </div>
                  {group.unreadMessages > 0 ? (
                    <Badge className="shrink-0" aria-label={t('unread', { count: group.unreadMessages })}>
                      <Mail className="size-3" aria-hidden="true" />
                      {group.unreadMessages}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1" title={t('members', { current: group.memberCount, max: group.maxMembers })}>
                    <Users className="size-3.5" aria-hidden="true" />
                    {group.memberCount}/{group.maxMembers}
                  </span>
                  <span className="flex items-center gap-1" title={t('weeklyTarget')}>
                   <MessageCircle className="size-3.5" aria-hidden="true" />
                    {group.weeklyTargetMinutes}′/{t('weekShort')}
                  </span>
                  <span className="min-w-0 flex-1 truncate" title={t('owner', { name: group.owner.fullName })}>
                    <Crown className="mr-1 inline size-3.5" aria-hidden="true" />
                    {group.owner.fullName}
                  </span>
                </div>

                <Progress value={(group.memberCount / Math.max(1, group.maxMembers)) * 100} className="h-1.5" aria-label={t('membersProgress')} />

                {group.challenge ? (
                  <div className="rounded-lg border border-violet/30 bg-violet/5 px-3 py-2 text-xs">
                    <p className="font-medium text-violet">{group.challenge.title}</p>
                    <p className="text-muted-foreground">
                      {t('challengeProgress', { current: group.challenge.current, target: group.challenge.target, unit: group.challenge.unit })}
                      {' · '}
                      {t('challengeReward', { xp: group.challenge.rewardXp })}
                    </p>
                  </div>
                ) : null}

                <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-muted-foreground">
                    {group.nextSessionAt ? t('nextSession', { time: formatRelative(group.nextSessionAt) }) : t('noSession')}
                  </span>
                  {group.isMember ? (
                    <Button size="sm" variant="outline" disabled={leave.isPending} onClick={() => leave.mutate(group.id)}>
                      {t('leave')}
                    </Button>
                  ) : (
                    <Button size="sm" disabled={join.isPending || group.isPending} onClick={() => join.mutate(group.id)}>
                      {group.isPending ? t('pendingButton') : t('join')}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CreateGroupDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        courses={(courses.data ?? []).map((course) => ({ id: course.id, name: course.name, shortName: course.shortName }))}
        onCreated={(group) => {
          setCreateOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['groups'] });
          toast.success(t('created', { name: group.name }));
        }}
      />
    </div>
  );
}

function CreateGroupDialog({
  open,
  onOpenChange,
  courses,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courses: Array<{ id: string; name: string; shortName: string }>;
  onCreated: (group: StudyGroup) => void;
}) {
  const t = useTranslations('groups.create');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [level, setLevel] = useState<StudyGroup['level']>('mixed');
  const [goal, setGoal] = useState('');
  const [weeklyTargetMinutes, setWeeklyTargetMinutes] = useState(240);
  const [maxMembers, setMaxMembers] = useState(8);
  const [visibility, setVisibility] = useState<StudyGroup['visibility']>('public');

  const create = useMutation({
    mutationFn: () =>
      groupsService.create({
        name: name.trim(),
        description: description.trim(),
        courseId: courseId || courses[0]?.id || 'crs_py',
        level,
        goal: goal.trim(),
        weeklyTargetMinutes,
        maxMembers,
        visibility,
      }),
    onSuccess: (group) => {
      onOpenChange(false);
      onCreated(group);
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('failed');
      toast.error(message);
    },
  });

  const canSubmit = name.trim().length >= 5 && description.trim().length >= 10 && courseId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="group-name">{t('nameLabel')}</Label>
            <Input id="group-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder={t('namePlaceholder')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="group-description">{t('descriptionLabel')}</Label>
            <Textarea id="group-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={500} placeholder={t('descriptionPlaceholder')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="group-course">{t('courseLabel')}</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger id="group-course"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {courses.map((course) => (
                    <SelectItem key={course.id} value={course.id}>{course.shortName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="group-level">{t('levelLabel')}</Label>
              <Select value={level} onValueChange={(value) => setLevel(value as StudyGroup['level'])}>
                <SelectTrigger id="group-level"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(LEVEL_KEYS) as StudyGroup['level'][]).map((item) => (
                    <SelectItem key={item} value={item}>{t(LEVEL_KEYS[item])}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="group-goal">{t('goalLabel')}</Label>
              <Input id="group-goal" value={goal} onChange={(event) => setGoal(event.target.value)} maxLength={120} placeholder={t('goalPlaceholder')} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="group-target">{t('weeklyTargetLabel')}</Label>
              <Input
                id="group-target"
                type="number"
                min={30}
                max={1200}
                value={weeklyTargetMinutes}
                onChange={(event) => setWeeklyTargetMinutes(Math.max(30, Math.min(1200, Number(event.target.value) || 240)))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="group-max">{t('maxMembersLabel')}</Label>
              <Input
                id="group-max"
                type="number"
                min={2}
                max={30}
                value={maxMembers}
                onChange={(event) => setMaxMembers(Math.max(2, Math.min(30, Number(event.target.value) || 8)))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="group-visibility">{t('visibilityLabel')}</Label>
              <Select value={visibility} onValueChange={(value) => setVisibility(value as StudyGroup['visibility'])}>
                <SelectTrigger id="group-visibility"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">{t('visibility.public')}</SelectItem>
                  <SelectItem value="private">{t('visibility.private')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button disabled={!canSubmit || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? t('submitting') : t('submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
