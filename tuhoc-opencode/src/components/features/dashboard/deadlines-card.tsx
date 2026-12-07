'use client';

import { CalendarDays, CheckCircle2, MapPin } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { SupportedLocale } from '@/lib/constants';
import { formatDeadlineLabel, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/common/empty-state';
import { Icon } from '@/components/common/icon';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CalendarEvent, CalendarEventType, DeadlineSummary } from '@/types';

const TYPE_ICON: Record<CalendarEventType, string> = {
  deadline: 'clock',
  exam: 'file-pen',
  class: 'book-open',
  'group-session': 'users-round',
  'study-plan': 'route',
  personal: 'user-round',
  reminder: 'bell',
};

const PRIORITY_CLASS: Record<CalendarEvent['priority'], string> = {
  urgent: 'border-destructive/40 bg-destructive/10 text-destructive',
  high: 'border-warning/40 bg-warning/15 text-warning-foreground',
  normal: 'border-border bg-muted/50 text-muted-foreground',
  low: 'border-border bg-muted/50 text-muted-foreground',
};

function DeadlineRow({ event }: { event: CalendarEvent }) {
  const t = useTranslations('dashboard.deadlines');
  const locale = useLocale() as SupportedLocale;

  return (
    <li>
      <div className="flex items-start gap-3 rounded-xl border border-transparent p-2 transition-colors hover:border-border hover:bg-accent/50">
        <span
          className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg"
          style={{ backgroundColor: `${event.colorHex}1a`, color: event.colorHex }}
          aria-hidden="true"
        >
          <Icon name={TYPE_ICON[event.type]} className="size-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{event.title}</p>
            {event.priority === 'urgent' || event.priority === 'high' ? (
              <Badge variant="outline" className={cn('shrink-0 rounded-md px-1.5 py-0 text-[10px]', PRIORITY_CLASS[event.priority])}>
                {t('urgent')}
              </Badge>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {event.courseName ? <span className="truncate">{event.courseName}</span> : null}
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3" aria-hidden="true" />
              {event.allDay ? formatDeadlineLabel(event.startAt, locale) : `${formatTime(event.startAt)} · ${formatDeadlineLabel(event.startAt, locale)}`}
            </span>
            {event.location ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" aria-hidden="true" />
                {event.location}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Deadline & lịch học sắp tới, chia theo mốc thời gian. */
export function DeadlinesCard({ deadlines }: { deadlines: DeadlineSummary }) {
  const t = useTranslations('dashboard.deadlines');

  const overdue = deadlines?.overdue ?? [];
  const today = deadlines?.today ?? [];
  const tomorrow = deadlines?.tomorrow ?? [];
  const thisWeek = deadlines?.thisWeek ?? [];
  const totalUpcoming = deadlines?.totalUpcoming ?? (today.length + tomorrow.length + thisWeek.length);

  const groups = [
    { key: 'overdue', label: t('overdue'), items: overdue },
    { key: 'today', label: t('today'), items: today },
    { key: 'tomorrow', label: t('tomorrow'), items: tomorrow },
    { key: 'thisWeek', label: t('thisWeek'), items: thisWeek },
  ] as const;

  const empty = totalUpcoming === 0 && overdue.length === 0;

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <span className="text-xs text-muted-foreground">
          {totalUpcoming}
        </span>
      </CardHeader>
      <CardContent>
        {empty ? (
          <EmptyState title={t('empty')} icon={<CheckCircle2 className="size-5" />} className="border-0 bg-transparent py-6" />
        ) : (
          <Tabs defaultValue={today.length > 0 ? 'today' : 'thisWeek'}>
            <TabsList className="grid h-9 w-full grid-cols-4">
              {groups.map((group) => (
                <TabsTrigger key={group.key} value={group.key} className="text-xs">
                  {group.label}
                  {group.items.length > 0 ? (
                    <span className="ml-1 rounded bg-muted px-1 text-[10px] tabular-nums text-muted-foreground">
                      {group.items.length}
                    </span>
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>

            {groups.map((group) => (
              <TabsContent key={group.key} value={group.key} className="mt-3">
                {group.items.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">{t('empty')}</p>
                ) : (
                  <ul className="space-y-1">
                    {group.items.slice(0, 5).map((event) => (
                      <DeadlineRow key={event.id} event={event} />
                    ))}
                  </ul>
                )}
              </TabsContent>
            ))}
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
