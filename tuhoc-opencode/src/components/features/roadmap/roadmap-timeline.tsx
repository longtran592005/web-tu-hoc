'use client';

import { useMemo } from 'react';import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Circle,
  Code2,
  ExternalLink,
  FileText,
  GripVertical,
  Layers,
  ListChecks,
  Lock,
  Play,
  RefreshCw,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { addVnDays } from '@/lib/vn-date';
import { milestoneStartDate } from '@/lib/roadmap';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { LearningPath, RoadmapItem, RoadmapMilestone } from '@/types';

/** Biểu tượng theo loại mục trong lộ trình */
const ITEM_ICON = {
  document: FileText,
  video: Play,
  quiz: ListChecks,
  flashcard: Layers,
  code: Code2,
  essay: FileText,
  project: BookOpen,
  revision: RefreshCw,
} as const;

/** Đường dẫn mở tài nguyên tương ứng với một mục lộ trình (null nếu chưa hỗ trợ) */
export function roadmapItemHref(item: RoadmapItem): string | null {
  switch (item.type) {
    case 'document':
      return item.resourceId ? `/documents/${item.resourceId}` : null;
    case 'video':
      return item.resourceId ? `/video/${item.resourceId}` : null;
    case 'quiz':
      return '/quiz';
    case 'flashcard':
      return '/flashcards';
    case 'code':
      return item.href ?? (item.problemId ? `/code/${item.problemId}` : '/code');
    case 'essay':
      return item.href ?? (item.essayId ? `/essays/${item.essayId}` : '/essays');
    default:
      return null;
  }
}

/**
 * **Dòng thời gian lộ trình theo tuần** (mốc 4, mục 4).
 *
 * Mỗi giai đoạn là một tuần: có khoảng ngày, tiến độ riêng và danh sách mục học.
 * Mục học **kéo–thả sắp xếp lại được**; nếu thứ tự mới vi phạm tiên quyết, service
 * vẫn giữ đúng thứ tự bạn chọn nhưng trả về cảnh báo để hiển thị ngay bên dưới.
 */
export function RoadmapTimeline({
  path,
  onToggleItem,
  onReorder,
  onOpenItem,
  pendingItemId,
  violations,
}: {
  path: LearningPath;
  onToggleItem: (item: RoadmapItem) => void;
  onReorder: (milestoneId: string, orderedItemIds: string[]) => void;
  onOpenItem: (item: RoadmapItem) => void;
  pendingItemId?: string | null;
  violations: Array<{ prerequisiteItemId: string; dependentItemId: string; message: string }>;
}) {
  const t = useTranslations('roadmap.timeline');
  const violationIds = useMemo(
    () => new Set(violations.flatMap((violation) => [violation.prerequisiteItemId, violation.dependentItemId])),
    [violations],
  );

  return (
    <div className="space-y-4">
      {violations.length > 0 ? (
        <div className="space-y-1 rounded-xl border border-warning/50 bg-warning/10 p-3 text-xs text-warning-foreground">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="size-3.5" aria-hidden="true" />
            {t('violationTitle')}
          </p>
          {violations.map((violation) => (
            <p key={`${violation.prerequisiteItemId}-${violation.dependentItemId}`}>• {violation.message}</p>
          ))}
        </div>
      ) : null}

      {path.milestones.map((milestone) => (
        <MilestoneCard
          key={milestone.id}
          milestone={milestone}
          path={path}
          violationIds={violationIds}
          pendingItemId={pendingItemId}
          onToggleItem={onToggleItem}
          onReorder={onReorder}
          onOpenItem={onOpenItem}
        />
      ))}
    </div>
  );
}

function MilestoneCard({
  milestone,
  path,
  violationIds,
  pendingItemId,
  onToggleItem,
  onReorder,
  onOpenItem,
}: {
  milestone: RoadmapMilestone;
  path: LearningPath;
  violationIds: Set<string>;
  pendingItemId?: string | null;
  onToggleItem: (item: RoadmapItem) => void;
  onReorder: (milestoneId: string, orderedItemIds: string[]) => void;
  onOpenItem: (item: RoadmapItem) => void;
}) {
  const t = useTranslations('roadmap.timeline');
  const weekStart = milestoneStartDate(path.startDate.slice(0, 10), milestone.weekStart);
  const weekEnd = addVnDays(milestoneStartDate(path.startDate.slice(0, 10), milestone.weekEnd), 6);
  const completedMinutes = milestone.items
    .filter((item) => item.completed)
    .reduce((total, item) => total + item.estimatedMinutes, 0);

  return (
    <Card className={cn(milestone.status === 'completed' && 'border-success/40')}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              {milestone.status === 'locked' ? (
                <Lock className="size-4 text-muted-foreground" aria-hidden="true" />
              ) : milestone.status === 'completed' ? (
                <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
              ) : (
                <Circle className="size-4 text-primary" aria-hidden="true" />
              )}
              {t('week', {
                index: milestone.weekStart + 1,
                title: (milestone.title || '').replace(/^Tuần\s+\d+:\s*/i, '').replace(/^Week\s+\d+:\s*/i, '') || milestone.title,
              })}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {t('weekRange', { from: formatDate(weekStart), to: formatDate(weekEnd) })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="font-normal">
              {t('minutes', { minutes: completedMinutes, target: milestone.targetMinutes })}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                'font-normal',
                milestone.status === 'completed' && 'border-success/50 text-success',
                milestone.status === 'in-progress' && 'border-primary/50 text-primary',
              )}
            >
              {t(`status.${milestone.status}`)}
            </Badge>
          </div>
        </div>
        {milestone.description ? (
          <p className="pt-1 text-xs text-muted-foreground">{milestone.description}</p>
        ) : null}
        <Progress
          className="mt-2"
          value={milestone.targetMinutes > 0 ? (completedMinutes / milestone.targetMinutes) * 100 : 0}
          aria-label={t('progressAria', { index: milestone.weekStart + 1, percent: milestone.progressPercent })}
        />
      </CardHeader>

      <CardContent className="space-y-2">
        <SortableItems
          milestone={milestone}
          violationIds={violationIds}
          pendingItemId={pendingItemId}
          onToggleItem={onToggleItem}
          onReorder={onReorder}
          onOpenItem={onOpenItem}
        />
      </CardContent>
    </Card>
  );
}

function SortableItems({
  milestone,
  violationIds,
  pendingItemId,
  onToggleItem,
  onReorder,
  onOpenItem,
}: {
  milestone: RoadmapMilestone;
  violationIds: Set<string>;
  pendingItemId?: string | null;
  onToggleItem: (item: RoadmapItem) => void;
  onReorder: (milestoneId: string, orderedItemIds: string[]) => void;
  onOpenItem: (item: RoadmapItem) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = milestone.items.map((item) => item.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    onReorder(milestone.id, arrayMove(ids, from, to));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={milestone.items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-2">
          {milestone.items.map((item) => (
            <SortableItem
              key={item.id}
              item={item}
              violated={violationIds.has(item.id)}
              pending={pendingItemId === item.id}
              onToggle={() => onToggleItem(item)}
              onOpen={() => onOpenItem(item)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableItem({
  item,
  violated,
  pending,
  onToggle,
  onOpen,
}: {
  item: RoadmapItem;
  violated: boolean;
  pending: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const t = useTranslations('roadmap.timeline');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const Icon = ITEM_ICON[item.type];
  const href = roadmapItemHref(item);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex items-start gap-2 rounded-xl border bg-card p-2.5',
        isDragging && 'z-10 shadow-lg ring-2 ring-primary/40',
        item.completed && 'opacity-70',
        violated && 'border-warning/60',
      )}
    >
      <button
        type="button"
        className="mt-0.5 cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
        aria-label={t('dragHandle', { title: item.title })}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggle}
        disabled={pending}
        aria-pressed={item.completed}
        aria-label={item.completed ? t('markIncomplete', { title: item.title }) : t('markComplete', { title: item.title })}
        className="mt-0.5 rounded-full text-muted-foreground transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
      >
        {item.completed ? (
          <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
        ) : (
          <Circle className="size-5" aria-hidden="true" />
        )}
      </button>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn('text-sm font-medium', item.completed && 'line-through')}>{item.title}</span>
          <Badge variant="outline" className="gap-1 font-normal text-[11px]">
            <Icon className="size-3" aria-hidden="true" />
            {t(`type.${item.type}`)}
          </Badge>
          <Badge variant="outline" className="font-normal text-[11px]">
            {t('itemMinutes', { minutes: item.estimatedMinutes })}
          </Badge>
          {item.required ? (
            <Badge variant="secondary" className="font-normal text-[11px]">
              {t('required')}
            </Badge>
          ) : null}
          {item.addressesWeakness ? (
            <Badge variant="outline" className="border-destructive/50 font-normal text-[11px] text-destructive">
              {t('weakness', { topic: item.addressesWeakness })}
            </Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{item.reason}</p>
        {item.courseName ? <p className="text-[11px] text-muted-foreground">{item.courseName}</p> : null}
      </div>

      {href ? (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 gap-1.5 text-xs"
          onClick={onOpen}
          aria-label={t('openAria', { title: item.title })}
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          {t('open')}
        </Button>
      ) : null}
    </li>
  );
}
