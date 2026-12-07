'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, CalendarPlus, Download, Link2, ListChecks, PencilLine, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { buildIcs, toIcsEvent } from '@/lib/ics';
import { cn } from '@/lib/utils';
import { calendarService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import type { CalendarEvent, CalendarEventType, CreateEventPayload } from '@/types';

/**
 * **Lịch học & deadline** (mốc 6, mục 5.3):
 *  - tổng hợp sự kiện hệ thống/giảng viên (deadline, thi, lớp học, nhóm) và sự
 *    kiện cá nhân người dùng tự tạo;
 *  - cá nhân có thể **đánh dấu hoàn thành / xoá** (ConfirmDialog thật);
 *  - **Xuất ICS** dùng chung cho Google/Outlook/Apple Calendar (lib/ics).
 */

const TYPE_LABEL_KEYS: Record<CalendarEventType, string> = {
  deadline: 'types.deadline',
  exam: 'types.exam',
  class: 'types.class',
  'group-session': 'types.groupSession',
  'study-plan': 'types.studyPlan',
  personal: 'types.personal',
  reminder: 'types.reminder',
};

const TYPE_BADGE_CLASS: Record<CalendarEventType, string> = {
  deadline: 'border-warning/40 text-warning-foreground',
  exam: 'border-destructive/40 text-destructive-foreground',
  class: 'border-primary/40 text-primary',
  'group-session': 'border-violet/40 text-violet',
  'study-plan': 'border-success/40 text-success-foreground',
  personal: 'border-border text-muted-foreground',
  reminder: 'border-info/40 text-info',
};

export function CalendarView() {
  const t = useTranslations('calendar');
  const queryClient = useQueryClient();

  const [typeFilter, setTypeFilter] = useState<CalendarEventType | 'all'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);

  const eventsQuery = useQuery({
    queryKey: ['calendar', 'events'],
    queryFn: () => calendarService.listEvents(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const deadlinesQuery = useQuery({
    queryKey: ['calendar', 'deadlines'],
    queryFn: () => calendarService.getDeadlines(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['calendar', 'events'] });
    void queryClient.invalidateQueries({ queryKey: ['calendar', 'deadlines'] });
  };

  const toggleComplete = useMutation({
    mutationFn: (event: CalendarEvent) => calendarService.updateEvent(event.id, { completed: !event.completed }),
    onSuccess: invalidate,
    onError: (error: unknown) => toast.error(error instanceof Error ? error.message : t('actionFailed')),
  });

  const remove = useMutation({
    mutationFn: (eventId: string) => calendarService.removeEvent(eventId),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidate();
      toast.success(t('deleted'));
    },
    onError: (error: unknown) => {
      setDeleteTarget(null);
      toast.error(error instanceof Error ? error.message : t('actionFailed'));
    },
  });

  const downloadIcs = useMutation({
    mutationFn: () => calendarService.listEvents(),
    onSuccess: (events) => {
      const ics = buildIcs(events.map((event) => toIcsEvent(event)));
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'alh-lich-hoc.ics';
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(t('icsExported', { count: events.length }));
    },
    onError: (error: unknown) => toast.error(error instanceof Error ? error.message : t('actionFailed')),
  });

  const events = useMemo(() => {
    const items = [...(eventsQuery.data ?? [])];
    items.sort((a, b) => a.startAt.localeCompare(b.startAt));
    return typeFilter === 'all' ? items : items.filter((item) => item.type === typeFilter);
  }, [eventsQuery.data, typeFilter]);

  const nowMs = Date.now();
  const upcoming = events.filter((event) => new Date(event.startAt).getTime() >= nowMs && !event.completed);
  const past = events.filter((event) => !upcoming.includes(event));

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" className="gap-2" disabled={downloadIcs.isPending} onClick={() => downloadIcs.mutate()} aria-label={t('exportIcs')}>
              <Download className="size-4" aria-hidden="true" />
              {t('exportIcs')}
            </Button>
            <Button className="gap-2" onClick={() => setCreateOpen(true)}>
              <CalendarPlus className="size-4" aria-hidden="true" />
              {t('createCta')}
            </Button>
          </div>
        }
      />

      {deadlinesQuery.data ? <DeadlineChips summary={deadlinesQuery.data} /> : null}

      <div className="flex items-center gap-3">
        <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as typeof typeFilter)}>
          <SelectTrigger className="w-52" aria-label={t('typeFilter')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allTypes')}</SelectItem>
            {(Object.keys(TYPE_LABEL_KEYS) as CalendarEventType[]).map((type) => (
              <SelectItem key={type} value={type}>{t(TYPE_LABEL_KEYS[type])}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">{t('count', { count: events.length })}</span>
      </div>

      {eventsQuery.isLoading ? (
        <ListSkeleton rows={5} />
      ) : events.length === 0 ? (
        <Card>
          <CardContent className="py-24">
            <EmptyState title={t('empty.title')} description={t('empty.description')} icon={<CalendarPlus className="size-5" />} className="border-0 bg-transparent" />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          <EventList events={upcoming} emptyLabel={t('emptyUpcoming')} />
          {past.length > 0 ? (
            <>
              <Separator className="my-3" />
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ListChecks className="size-3.5" aria-hidden="true" />
                {t('pastSection')}
              </p>
              <EventList events={past} emptyLabel="" />
            </>
          ) : null}
        </div>
      )}

      <CreateEventDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          setCreateOpen(false);
          invalidate();
          toast.success(t('created'));
        }}
      />

      {/* Xoá sự kiện cá nhân — qua ConfirmDialog thật */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('deleteConfirm.title')}
        description={t('deleteConfirm.description', { title: deleteTarget?.title ?? '' })}
        confirmLabel={t('deleteConfirm.confirm')}
        cancelLabel={t('deleteConfirm.cancel')}
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}

function DeadlineChips({ summary }: { summary: import('@/types').DeadlineSummary }) {
  const t = useTranslations('calendar.chips');
  const chips: Array<{ label: string; count: number; accent: string }> = [
    { label: t('overdue'), count: summary.overdue.length, accent: 'border-destructive/40 text-destructive-foreground' },
    { label: t('today'), count: summary.today.length, accent: 'border-warning/40 text-warning-foreground' },
    { label: t('tomorrow'), count: summary.tomorrow.length, accent: 'border-info/40 text-info' },
    { label: t('thisWeek'), count: summary.thisWeek.length, accent: 'border-primary/40 text-primary' },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <Badge key={chip.label} variant="outline" className={cn('gap-1 font-normal', chip.accent)}>
          {chip.label}: <span className="tabular-nums font-semibold">{chip.count}</span>
        </Badge>
      ))}
    </div>
  );
}

function EventList({ events, emptyLabel }: { events: CalendarEvent[]; emptyLabel: string }) {
  const t = useTranslations('calendar');
  const queryClient = useQueryClient();

  const toggle = useMutation({
    mutationFn: (event: CalendarEvent) => calendarService.updateEvent(event.id, { completed: !event.completed }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });

  const remove = useMutation({
    mutationFn: (eventId: string) => calendarService.removeEvent(eventId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });

  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);

  if (events.length === 0) {
    return emptyLabel ? (
      <Card className="border-dashed">
        <CardContent className="py-6 text-center text-sm text-muted-foreground">{emptyLabel}</CardContent>
      </Card>
    ) : null;
  }

  return (
    <>
      {events.map((event) => {
        const isOwn = event.createdBy === 'user';
        const overdue = !event.completed && new Date(event.endAt).getTime() < Date.now();
        return (
          <Card key={event.id} className={cn(event.completed && 'opacity-60', overdue && 'border-destructive/50')}>
            <CardContent className="flex items-center gap-3 py-3.5">
              <span className="size-9 shrink-0 rounded-xl" style={{ backgroundColor: event.colorHex }} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={cn('font-normal', TYPE_BADGE_CLASS[event.type])}>
                    {t(TYPE_LABEL_KEYS[event.type])}
                  </Badge>
                  {event.courseName ? <Badge variant="secondary" className="font-normal">{event.courseName}</Badge> : null}
                  {overdue ? <Badge variant="outline" className="border-destructive/50 text-destructive-foreground">{t('overdueNote')}</Badge> : null}
                  {event.location ? (
                    <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Link2 className="size-3" aria-hidden="true" />
                      {event.location}
                    </span>
                  ) : null}
                </div>
                <p className={cn('truncate pt-1 text-sm font-medium', event.completed && 'line-through')}>{event.title}</p>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <AlarmClock className="size-3" aria-hidden="true" />
                  {formatDateTime(event.startAt)}
                  {event.allDay ? ` · ${t('allDay')}` : ''}
                  {' · '}
                  {event.createdBy === 'teacher' ? t('fromTeacher') : t('ownEvent')}
                </p>
              </div>

              <Checkbox
                checked={event.completed}
                disabled={!isOwn || toggle.isPending}
                aria-label={event.completed ? t('markIncomplete') : t('markComplete')}
                onCheckedChange={() => toggle.mutate(event)}
              />
              {isOwn ? (
                <Button size="icon" variant="ghost" className="size-7" aria-label={t('delete')} onClick={() => setDeleteTarget(event)}>
                  <Trash2 className="size-3.5 text-destructive" aria-hidden="true" />
                </Button>
              ) : null}
            </CardContent>
          </Card>
        );
      })}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('deleteConfirm.title')}
        description={t('deleteConfirm.description', { title: deleteTarget?.title ?? '' })}
        confirmLabel={t('deleteConfirm.confirm')}
        cancelLabel={t('deleteConfirm.cancel')}
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id);
        }}
      />
    </>
  );
}

function CreateEventDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const t = useTranslations('calendar.create');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('19:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState<CreateEventPayload['priority']>('normal');
  const [type, setType] = useState<CalendarEventType>('personal');
  const [allDay, setAllDay] = useState(false);

  const create = useMutation({
    mutationFn: () => {
      const startAt = new Date(`${date}T${allDay ? '00:00' : time}:00`);
      const endAt = new Date(startAt.getTime() + durationMinutes * 60_000);
      return calendarService.createEvent({
        title: title.trim(),
        description: description.trim() || undefined,
        type,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        allDay,
        location: location.trim() || undefined,
        reminderMinutes: [30],
        priority,
      });
    },
    onSuccess: () => {
      onOpenChange(false);
      onCreated();
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : t('failed'));
    },
  });

  const canSubmit = title.trim().length >= 3 && /^\d{4}-\d{2}-\d{2}$/.test(date);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="event-title">{t('titleLabel')}</Label>
            <Input id="event-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder={t('titlePlaceholder')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="event-description">{t('descriptionLabel')}</Label>
            <Input id="event-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={300} placeholder={t('descriptionPlaceholder')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="event-date">{t('dateLabel')}</Label>
              <Input id="event-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="event-time">{t('timeLabel')}</Label>
              <Input id="event-time" type="time" value={time} disabled={allDay} onChange={(event) => setTime(event.target.value || '19:00')} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="event-duration">{t('durationLabel')}</Label>
              <Input
                id="event-duration"
                type="number"
                min={15}
                max={480}
                value={durationMinutes}
                disabled={allDay}
                onChange={(event) => setDurationMinutes(Math.max(15, Math.min(480, Number(event.target.value) || 60)))}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="event-type">{t('typeLabel')}</Label>
              <Select value={type} onValueChange={(value) => setType(value as CalendarEventType)}>
                <SelectTrigger id="event-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['personal', 'reminder', 'study-plan'] as CalendarEventType[]).map((item) => (
                    <SelectItem key={item} value={item}>{t(TYPE_LABEL_KEYS[item])}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="event-priority">{t('priorityLabel')}</Label>
              <Select value={priority} onValueChange={(value) => setPriority(value as typeof priority)}>
                <SelectTrigger id="event-priority"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">{t('priorities.low')}</SelectItem>
                  <SelectItem value="normal">{t('priorities.normal')}</SelectItem>
                  <SelectItem value="high">{t('priorities.high')}</SelectItem>
                  <SelectItem value="urgent">{t('priorities.urgent')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="event-location">{t('locationLabel')}</Label>
            <Input id="event-location" value={location} onChange={(event) => setLocation(event.target.value)} maxLength={160} placeholder="B202 /meetings/…" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={allDay} onCheckedChange={(checked) => setAllDay(Boolean(checked))} aria-label={t('allDay')} />
            {t('allDay')}
          </label>
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <PencilLine className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t('allowedNote')}
          </p>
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
