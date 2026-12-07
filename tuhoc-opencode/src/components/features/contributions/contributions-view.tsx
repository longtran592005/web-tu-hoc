'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, FileText, FileUp, Link2, RotateCcw, Star, UploadCloud, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { contributionsService, coursesService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/use-auth';
import type { Contribution } from '@/types';

/**
 * **Đóng góp học liệu** (mốc 6, mục 3b):
 *  - sinh viên nộp tài liệu → chờ duyệt (status badge rõ ràng);
 *  - đánh giá ⭐ học liệu đã duyệt (không tự đánh giá bài của mình);
 *  - **chỉ giảng viên/admin** được duyệt (quyền `library:review-contribution`):
 *    Duyệt (+40 XP cho người đóng góp, một lần duy nhất), Yêu cầu chỉnh sửa,
 *    Từ chối — mỗi quyết định đều qua ConfirmDialog ghi nhận rõ.
 */

const STATUS_KEYS: Record<Contribution['status'], string> = {
  pending: 'status.pending',
  approved: 'status.approved',
  rejected: 'status.rejected',
  'revision-requested': 'status.revisionRequested',
};

const RESOURCE_TYPES = ['pdf', 'document', 'slide', 'video', 'quiz', 'external'];

export function ContributionsView() {
  const t = useTranslations('contributions');
  const queryClient = useQueryClient();
  const { hasPermission, user } = useAuth();

  const canReview = hasPermission('library:review-contribution');
  const currentUserId = user?.id ?? '';

  const [status, setStatus] = useState<ContributionFiltersState>('all');
  const [courseId, setCourseId] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<Contribution | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Contribution | null>(null);
  const [revisionTarget, setRevisionTarget] = useState<Contribution | null>(null);
  const [revisionNote, setRevisionNote] = useState('');

  const courses = useQuery({
    queryKey: ['courses', 'list'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.long,
  });

  const list = useQuery({
    queryKey: ['contributions', 'list', status, courseId],
    queryFn: () => contributionsService.list({ status, courseId: courseId === 'all' ? undefined : courseId }),
    staleTime: QUERY_STALE_TIME.short,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['contributions'] });
  };

  const rate = useMutation({
    mutationFn: ({ id, stars }: { id: string; stars: number }) => contributionsService.rate(id, stars),
    onSuccess: invalidate,
    onError: (error: unknown) => toast.error(error instanceof Error ? error.message : t('rateFailed')),
  });

  const approve = useMutation({
    mutationFn: (id: string) => contributionsService.approve(id),
    onSuccess: (contribution) => {
      setApproveTarget(null);
      invalidate();
      toast.success(t('approve.success', { xp: 40 }), { description: contribution.title });
    },
    onError: (error: unknown) => {
      setApproveTarget(null);
      toast.error(error instanceof Error ? error.message : t('reviewFailed'));
    },
  });

  const requestRevision = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => contributionsService.requestRevision(id, { note }),
    onSuccess: (contribution) => {
      setRevisionTarget(null);
      invalidate();
      toast.success(t('revision.success'), { description: contribution.title });
    },
    onError: (error: unknown) => {
      setRevisionTarget(null);
      toast.error(error instanceof Error ? error.message : t('reviewFailed'));
    },
  });

  const reject = useMutation({
    mutationFn: (id: string) => contributionsService.reject(id, { note: t('reject.noteDefault') }),
    onSuccess: (contribution) => {
      setRejectTarget(null);
      invalidate();
      toast.success(t('reject.success'), { description: contribution.title });
    },
    onError: (error: unknown) => {
      setRejectTarget(null);
      toast.error(error instanceof Error ? error.message : t('reviewFailed'));
    },
  });

  const items = list.data ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button className="gap-2" onClick={() => setCreateOpen(true)}>
            <UploadCloud className="size-4" aria-hidden="true" />
            {t('contributeCta')}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={status} onValueChange={(value) => setStatus(value as ContributionFiltersState)}>
          <TabsList>
            <TabsTrigger value="all">{t('tabs.all')}</TabsTrigger>
            <TabsTrigger value="mine">{t('tabs.mine')}</TabsTrigger>
            <TabsTrigger value="pending">{t('status.pending')}</TabsTrigger>
            <TabsTrigger value="approved">{t('status.approved')}</TabsTrigger>
            {canReview ? (
              <>
                <TabsTrigger value="revision-requested">{t('status.revisionRequested')}</TabsTrigger>
                <TabsTrigger value="rejected">{t('status.rejected')}</TabsTrigger>
              </>
            ) : null}
          </TabsList>
        </Tabs>

        <Select value={courseId} onValueChange={setCourseId}>
          <SelectTrigger className="w-56" aria-label={t('course')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allCourses')}</SelectItem>
            {(courses.data ?? []).map((course) => (
              <SelectItem key={course.id} value={course.id}>{course.shortName}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.isLoading ? (
        <ListSkeleton rows={4} />
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-24">
            <EmptyState title={t('empty.title')} description={t('empty.description')} icon={<FileUp className="size-5" />} className="border-0 bg-transparent" />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((contribution) => (
            <Card key={contribution.id}>
              <CardContent className="flex flex-col gap-3 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={contribution.status === 'approved' ? 'outline' : 'secondary'} className={cn(STATUS_BADGE_CLASS[contribution.status])}>
                    {t(STATUS_KEYS[contribution.status])}
                  </Badge>
                  <Badge variant="secondary" className="font-normal">{contribution.courseName}</Badge>
                  <Badge variant="outline" className="font-normal uppercase">{contribution.resourceType}</Badge>
                  {contribution.tags.map((tag) => (
                    <span key={tag} className="text-[11px] text-muted-foreground">#{tag}</span>
                  ))}
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {contribution.contributor.fullName} · {formatRelative(contribution.createdAt)}
                  </span>
                </div>

                <div>
                  <p className="font-medium leading-snug">{contribution.title}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{contribution.description}</p>
                </div>

                {contribution.externalUrl ? (
                  <a href={contribution.externalUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
                    <Link2 className="size-3.5" aria-hidden="true" />
                    {t('externalLink')}
                  </a>
                ) : null}

                {contribution.reviewNote ? (
                  <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                    <span className="font-medium">{t('reviewNote')}</span>&nbsp;{contribution.reviewNote}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {contribution.status === 'approved' ? (
                    <RatingControl
                      average={contribution.averageRating}
                      count={contribution.ratingCount}
                      mine={contribution.myRating ?? 0}
                      canRate={contribution.contributor.id !== currentUserId}
                      pending={rate.isPending}
                      t={t}
                      onRate={(stars) => rate.mutate({ id: contribution.id, stars })}
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">{t('rateHint')}</span>
                  )}

                  {canReview && contribution.status !== 'approved' ? (
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" className="gap-1" disabled={requestRevision.isPending} onClick={() => { setRevisionNote(''); setRevisionTarget(contribution); }}>
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        {t('revision.cta')}
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1 text-destructive" disabled={reject.isPending} onClick={() => setRejectTarget(contribution)}>
                        <X className="size-3.5" aria-hidden="true" />
                        {t('reject.cta')}
                      </Button>
                      <Button size="sm" className="gap-1" disabled={approve.isPending} onClick={() => setApproveTarget(contribution)}>
                        <CheckCheck className="size-3.5" aria-hidden="true" />
                        {t('approve.cta')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ============================ Hộp thoại xác nhận ============================ */}
      <CreateContributionDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        courses={(courses.data ?? []).map((course) => ({ id: course.id, name: course.name }))}
        onCreated={() => {
          setCreateOpen(false);
          invalidate();
          toast.success(t('create.success'));
        }}
      />

      {/* Duyệt: cộng 40 XP cho người đóng góp (một lần) */}
      <ConfirmDialog
        open={approveTarget !== null}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
        title={t('approve.title')}
        description={t('approve.description', { title: approveTarget?.title ?? '', xp: 40 })}
        confirmLabel={t('approve.cta')}
        cancelLabel={t('approve.cancel')}
        loading={approve.isPending}
        onConfirm={() => {
          if (approveTarget) approve.mutate(approveTarget.id);
        }}
      />

      {/* Từ chối */}
      <ConfirmDialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        title={t('reject.title')}
        description={t('reject.description', { title: rejectTarget?.title ?? '' })}
        confirmLabel={t('reject.cta')}
        cancelLabel={t('reject.cancel')}
        destructive
        loading={reject.isPending}
        onConfirm={() => {
          if (rejectTarget) reject.mutate(rejectTarget.id);
        }}
      />

      {/* Yêu cầu chỉnh sửa — kèm ghi chú */}
      <ConfirmDialog
        open={revisionTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevisionTarget(null);
        }}
        title={t('revision.title')}
        description={
          <div className="space-y-2">
            <p>{t('revision.description', { title: revisionTarget?.title ?? '' })}</p>
            <Textarea
              value={revisionNote}
              onChange={(event) => setRevisionNote(event.target.value)}
              placeholder={t('revision.notePlaceholder')}
              rows={3}
              maxLength={500}
            />
          </div>
        }
        confirmLabel={t('revision.cta')}
        cancelLabel={t('revision.cancel')}
        loading={requestRevision.isPending}
        onConfirm={() => {
          if (revisionTarget) requestRevision.mutate({ id: revisionTarget.id, note: revisionNote.trim() || t('revision.noteDefault') });
        }}
      />
    </div>
  );
}

type ContributionFiltersState = 'all' | 'mine' | Contribution['status'];

const STATUS_BADGE_CLASS: Record<Contribution['status'], string> = {
  pending: 'border-warning/40 bg-warning/10 text-warning-foreground',
  approved: 'border-success/40 bg-success/10 text-success-foreground',
  rejected: 'border-destructive/40 bg-destructive/10 text-destructive-foreground',
  'revision-requested': 'border-violet/40 bg-violet/10 text-violet',
};

function RatingControl({
  average,
  count,
  mine,
  canRate,
  pending,
  t,
  onRate,
}: {
  average: number;
  count: number;
  mine: number;
  canRate: boolean;
  pending: boolean;
  t: ReturnType<typeof useTranslations>;
  onRate: (stars: number) => void;
}) {
  void t;
  return (
    <div className="flex items-center gap-2">
      <span className="flex items-center gap-1 text-xs text-muted-foreground" title={t('averageRating', { value: average.toFixed(1), count })}>
        <Star className="size-3.5 fill-warning text-warning" aria-hidden="true" />
        {average > 0 ? average.toFixed(1) : '–'} ({count})
      </span>
      {canRate ? (
        <div className="flex items-center gap-0.5" role="radiogroup" aria-label={t('rateAria')}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={mine === star}
              disabled={pending}
              className="rounded p-0.5 outline-none focus-visible:ring-1 focus-visible:ring-ring"
              onClick={() => onRate(star)}
            >
              <Star className={cn('size-4', star <= mine ? 'fill-warning text-warning' : 'text-muted-foreground')} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : (
        <span className="text-[11px] text-muted-foreground">{t('ownContribution')}</span>
      )}
    </div>
  );
}

function CreateContributionDialog({
  open,
  onOpenChange,
  courses,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courses: Array<{ id: string; name: string }>;
  onCreated: () => void;
}) {
  const t = useTranslations('contributions.create');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [resourceType, setResourceType] = useState('document');
  const [tags, setTags] = useState('');
  const [externalUrl, setExternalUrl] = useState('');

  const create = useMutation({
    mutationFn: () =>
      contributionsService.create({
        title: title.trim(),
        description: description.trim(),
        courseId: courseId || courses[0]?.id || 'crs_py',
        resourceType,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 5),
        externalUrl: externalUrl.trim() || undefined,
      }),
    onSuccess: () => {
      onOpenChange(false);
      onCreated();
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : t('failed');
      toast.error(message);
    },
  });

  const canSubmit =
    title.trim().length >= 5 &&
    description.trim().length >= 10 &&
    courseId &&
    /^\s*https?:\/\//.test(externalUrl); /* dùng tệp hoặc liên kết — mock yêu cầu 1 trong 2 */

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="contrib-title">{t('titleLabel')}</Label>
            <Input id="contrib-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder={t('titlePlaceholder')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="contrib-description">{t('descriptionLabel')}</Label>
            <Textarea id="contrib-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={500} placeholder={t('descriptionPlaceholder')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="contrib-course">{t('courseLabel')}</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger id="contrib-course"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {courses.map((course) => (
                    <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="contrib-type">{t('typeLabel')}</Label>
              <Select value={resourceType} onValueChange={setResourceType}>
                <SelectTrigger id="contrib-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RESOURCE_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>{type.toUpperCase()}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="contrib-tags">{t('tagsLabel')}</Label>
            <Input id="contrib-tags" value={tags} onChange={(event) => setTags(event.target.value)} placeholder={t('tagsPlaceholder')} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="contrib-url">{t('urlLabel')}</Label>
            <Input id="contrib-url" value={externalUrl} onChange={(event) => setExternalUrl(event.target.value)} placeholder="https://…" />
          </div>
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <FileText className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t('pendingNote')}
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
