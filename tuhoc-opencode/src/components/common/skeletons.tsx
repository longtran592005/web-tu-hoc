import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Khung xương cho một thẻ có tiêu đề + vài dòng. */
export function CardSkeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="gap-2">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3 w-1/2" />
      </CardHeader>
      <CardContent className="space-y-2">
        {Array.from({ length: lines }).map((_, index) => (
          <Skeleton key={index} className="h-3 w-full" style={{ width: `${90 - index * 12}%` }} />
        ))}
      </CardContent>
    </Card>
  );
}

/** Khung xương danh sách dạng hàng. */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-xl border border-border/60 p-3">
          <Skeleton className="size-10 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-8 w-20 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/** Khung xương cho lưới thẻ thống kê. */
export function StatsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <Card key={index}>
          <CardContent className="space-y-3 p-5">
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-7 w-1/3" />
            <Skeleton className="h-2 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** Khung xương chung cho view được nạp động ở cấp tuyến (Mốc 8b). */
export function PageLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}

/** Khung xương tổng hợp cho trang dashboard. */
export function DashboardSkeleton() {
  return (
    <div className="min-h-[calc(100dvh-9rem)] space-y-6" aria-busy="true">
      <Skeleton className="h-32 w-full rounded-2xl" />
      <StatsSkeleton />
      <div className="grid gap-6 lg:grid-cols-3">
        <CardSkeleton className="lg:col-span-2" lines={6} />
        <CardSkeleton lines={4} />
      </div>
    </div>
  );
}

/**
 * Khung xương trang video: giữ đúng tỉ lệ 16:9 của trình phát và chiều cao panel
 * bên cạnh để iframe/player thật không đẩy nội dung khi nạp xong (CLS).
 */
export function VideoSkeleton() {
  return (
    <div className="min-h-[calc(100dvh-9rem)] space-y-4" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-8 w-24 rounded-md" />
        <div className="space-y-1">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-muted">
            <Skeleton className="h-full w-full rounded-none" />
          </div>
          <div className="space-y-3 rounded-lg border border-border/60 p-4">
            <Skeleton className="h-4 w-48" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        </div>
        <div className="hidden h-[34rem] rounded-xl border border-border/60 p-4 lg:block">
          <Skeleton className="h-5 w-32" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Khung xương trang AI cố vấn: chiều cao cố định để đổi view không gây CLS. */
export function AdvisorSkeleton() {
  return (
    <div className="min-h-[calc(100dvh-9rem)] space-y-4" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_20rem]">
        <div className="hidden h-[calc(100dvh-14rem)] rounded-2xl border border-border/60 p-3 lg:block">
          <Skeleton className="h-9 w-full" />
          <div className="mt-3 space-y-2">
            {Array.from({ length: 7 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        </div>
        <div className="flex h-[calc(100dvh-14rem)] min-h-[30rem] flex-col rounded-2xl border border-border/60 p-4">
          <div className="flex-1 space-y-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className={index % 2 ? 'ms-auto w-2/3' : 'w-3/4'}>
                <Skeleton className="h-16 w-full rounded-2xl" />
              </div>
            ))}
          </div>
          <Skeleton className="mt-4 h-20 w-full rounded-xl" />
        </div>
        <div className="hidden h-[calc(100dvh-14rem)] rounded-2xl border border-border/60 p-3 xl:block">
          <Skeleton className="h-7 w-32" />
          <div className="mt-3 space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Khung xương panel chat nổi (chỉ xuất hiện sau khi người dùng bấm nút). */
export function AdvisorPanelSkeleton() {
  return (
    <section
      aria-hidden="true"
      className="fixed inset-x-3 bottom-3 top-16 z-40 flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto sm:h-[32rem] sm:w-[24rem]"
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-7 w-20" />
      </div>
      <div className="flex-1 space-y-3 p-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-xl" />
        ))}
      </div>
      <div className="p-3">
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    </section>
  );
}

/** Khung xương trang luyện code: giữ chỗ hai cột và chiều cao editor. */
export function CodeSkeleton() {
  return (
    <div className="min-h-[calc(100dvh-9rem)] space-y-5" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="h-[36rem] rounded-2xl border border-border/60 p-4">
          <Skeleton className="h-5 w-28" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 12 }).map((_, index) => (
              <Skeleton key={index} className="h-3 w-full" style={{ width: `${95 - (index % 5) * 8}%` }} />
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className="h-[26rem] rounded-2xl border border-border/60 p-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-4 h-[20rem] w-full rounded-xl" />
          </div>
          <div className="h-40 rounded-2xl border border-border/60 p-4">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="mt-4 h-20 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
