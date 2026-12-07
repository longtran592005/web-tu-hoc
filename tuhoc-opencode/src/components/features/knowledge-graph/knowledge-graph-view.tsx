'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  LayoutGrid,
  Loader,
  Route,
  Sparkles,
  Table2,
  Workflow,
} from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { curriculumService } from '@/services/curriculum.service';
import { programsService } from '@/services/programs.service';
import type { EnrollmentGraphNode } from '@/types/curriculum';
import { ModuleDetailDrawer } from './module-detail-drawer';

// Nạp động React Flow Graph Canvas
const GraphCanvas = dynamic(
  () => import('./graph-canvas').then((mod) => mod.GraphCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="h-[36rem] w-full animate-pulse rounded-2xl bg-muted/40 flex items-center justify-center text-muted-foreground text-sm">
        Đang dựng sơ đồ mạng lộ trình học tập...
      </div>
    ),
  }
);

export function KnowledgeGraphView() {
  const [graphSource, setGraphSource] = useState<'track' | 'ctdt'>('track');
  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<EnrollmentGraphNode | null>(null);

  // 1. Tải danh sách lộ trình người dùng đã chọn
  const { data: enrollments = [], isLoading: enrollmentsLoading } = useQuery({
    queryKey: ['curriculum', 'enrollments'],
    queryFn: () => curriculumService.getMyEnrollments(),
  });

  const { data: ctdtGraph, isLoading: ctdtGraphLoading } = useQuery({
    queryKey: ['programs', 'graph', 'dhtb-cntt'],
    queryFn: () => programsService.getProgramGraph('dhtb-cntt'),
    enabled: graphSource === 'ctdt' || enrollments.length === 0,
  });

  const effectiveSource: 'track' | 'ctdt' =
    graphSource === 'ctdt' || enrollments.length === 0 ? 'ctdt' : 'track';

  const ctdtBySemester = useMemo(() => {
    const map = new Map<number, NonNullable<typeof ctdtGraph>['nodes']>();
    for (const node of ctdtGraph?.nodes ?? []) {
      const sem = node.semester || 8;
      const arr = map.get(sem) ?? [];
      arr.push(node);
      map.set(sem, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [ctdtGraph]);

  const ctdtPrereqsByTarget = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const e of ctdtGraph?.edges ?? []) {
      const arr = map.get(e.target) ?? [];
      arr.push(e.source);
      map.set(e.target, arr);
    }
    return map;
  }, [ctdtGraph]);

  // Chọn lộ trình đang active
  const activeEnrollment = useMemo(() => {
    if (!enrollments.length) return null;
    if (selectedEnrollmentId) {
      return enrollments.find((e) => e.id === selectedEnrollmentId) || enrollments[0];
    }
    return enrollments[0];
  }, [enrollments, selectedEnrollmentId]);

  const effectiveEnrollmentId = activeEnrollment?.id;

  // 2. Tải dữ liệu sơ đồ mạng (DAG) của lộ trình đã chọn
  const { data: graphData, isLoading: graphLoading } = useQuery({
    queryKey: ['curriculum-enrollment-graph', effectiveEnrollmentId],
    queryFn: () => curriculumService.getEnrollmentGraph(effectiveEnrollmentId!),
    enabled: Boolean(effectiveEnrollmentId),
  });

  if (enrollmentsLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto px-4 py-8">
        <div className="h-10 w-64 bg-muted animate-pulse rounded-lg" />
        <div className="h-20 bg-muted animate-pulse rounded-2xl" />
        <div className="h-[36rem] bg-muted animate-pulse rounded-2xl" />
      </div>
    );
  }

  // Trường hợp chưa có cả lộ trình lẫn đồ thị CTĐT
  if (enrollments.length === 0 && !ctdtGraphLoading && (!ctdtGraph || ctdtGraph.nodes.length === 0)) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4">
        <EmptyState
          icon={<Route className="size-6 text-primary" />}
          title="Chưa có lộ trình học tập"
          description="Bạn chưa đăng ký lộ trình nào. Hãy chọn một lộ trình để kích hoạt sơ đồ mạng kiến thức theo mục tiêu nghề nghiệp của bạn."
          action={
            <Button asChild size="sm">
              <Link href="/roadmap">Khám phá và chọn lộ trình ngay</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (effectiveSource === 'ctdt') {
    return (
      <div className="space-y-6 max-w-7xl mx-auto px-4 py-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <PageHeader
            title="Sơ đồ mạng kiến thức: CTĐT ĐH Thái Bình"
            description="Đồ thị tiên quyết theo học kỳ (trái → phải). Các môn có nhãn Dùng chung đồng bộ trực tiếp với lộ trình lĩnh vực."
          />
          <div className="flex items-center gap-2">
            {enrollments.length > 0 && (
              <Tabs value={effectiveSource} onValueChange={(v) => setGraphSource(v as 'track' | 'ctdt')}>
                <TabsList className="bg-muted p-1">
                  <TabsTrigger value="track" className="text-xs px-3">
                    Lộ trình lĩnh vực
                  </TabsTrigger>
                  <TabsTrigger value="ctdt" className="text-xs px-3">
                    CTĐT ĐH Thái Bình
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            )}
            <Button asChild size="sm" variant="outline" className="text-xs">
              <Link href="/program">Về trang CTĐT</Link>
            </Button>
          </div>
        </div>

        {ctdtGraphLoading ? (
          <div className="h-96 rounded-2xl bg-muted animate-pulse" />
        ) : (
          <div className="overflow-x-auto pb-4">
            <div className="flex gap-4 min-w-max">
              {ctdtBySemester.map(([sem, semNodes]) => (
                <Card key={sem} className="w-72 shrink-0">
                  <CardHeader className="py-3 border-b bg-muted/30">
                    <CardTitle className="text-sm flex items-center justify-between">
                      <span>Học kỳ {sem}</span>
                      <Badge variant="outline" className="text-[11px]">
                        {semNodes.length} môn
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 space-y-2.5">
                    {semNodes.map((n) => {
                      const prereqs = ctdtPrereqsByTarget.get(n.id) ?? [];
                      return (
                        <div key={n.id} className="rounded-lg border p-2.5 bg-card space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-1">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {n.id}
                            </Badge>
                            <div className="flex items-center gap-1">
                              {n.isSharedWithTrack && (
                                <Badge variant="secondary" className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  Dùng chung
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-[10px]">
                                {n.credits} TC
                              </Badge>
                            </div>
                          </div>
                          <p className="font-semibold leading-snug">{n.label}</p>
                          {prereqs.length > 0 && (
                            <p className="text-[11px] text-muted-foreground">
                              ← Tiên quyết: {prereqs.join(', ')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const nodes = graphData?.nodes || [];
  const edges = graphData?.edges || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <PageHeader
            title={`Sơ đồ mạng kiến thức: ${activeEnrollment?.trackTitle || 'Lộ trình học'}`}
            description="Cấu trúc mạng các học phần và quan hệ tiên quyết (DAG). Môn nền tảng là gốc của các chuyên ngành tiếp theo."
          />
        </div>

        {/* Chuyển chế độ xem */}
        <div className="flex items-center gap-2">
          <Tabs
            value={effectiveSource}
            onValueChange={(v) => setGraphSource(v as 'track' | 'ctdt')}
            className="w-auto"
          >
            <TabsList className="bg-muted p-1">
              <TabsTrigger value="track" className="text-xs px-3">
                Lộ trình lĩnh vực
              </TabsTrigger>
              <TabsTrigger value="ctdt" className="text-xs px-3">
                CTĐT ĐH Thái Bình
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Tabs
            value={viewMode}
            onValueChange={(v) => setViewMode(v as 'graph' | 'table')}
            className="w-auto"
          >
            <TabsList className="bg-muted p-1">
              <TabsTrigger value="graph" className="text-xs gap-1.5 px-3">
                <Workflow className="h-3.5 w-3.5" /> Sơ đồ mạng
              </TabsTrigger>
              <TabsTrigger value="table" className="text-xs gap-1.5 px-3">
                <Table2 className="h-3.5 w-3.5" /> Danh sách bảng
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Button asChild size="sm" variant="default" className="text-xs gap-1.5 shadow-sm">
            <Link href="/roadmap">
              <BookOpen className="h-3.5 w-3.5" /> Sang tuần học
            </Link>
          </Button>
        </div>
      </div>

      {/* Tabs chuyển đổi nếu học 2 lĩnh vực song song */}
      {enrollments.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 p-3 bg-muted/40 rounded-xl border">
          <span className="text-xs font-semibold text-muted-foreground mr-1 flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-primary" /> Lĩnh vực đang học:
          </span>
          {enrollments.map((enr) => {
            const isCurrent = enr.id === activeEnrollment?.id;
            return (
              <Button
                key={enr.id}
                size="sm"
                variant={isCurrent ? 'default' : 'outline'}
                onClick={() => {
                  setSelectedEnrollmentId(enr.id);
                  setSelectedNode(null);
                }}
                className={`text-xs h-8 ${isCurrent ? 'shadow-sm' : 'bg-background'}`}
              >
                {enr.trackCode}: {enr.trackTitle}
              </Button>
            );
          })}
        </div>
      )}

      {/* Overview stat bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="bg-card">
          <CardContent className="p-3 text-center">
            <p className="text-[11px] text-muted-foreground">Tổng số học phần</p>
            <p className="text-xl font-bold text-foreground mt-0.5">{nodes.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-3 text-center">
            <p className="text-[11px] text-muted-foreground">Quan hệ tiên quyết</p>
            <p className="text-xl font-bold text-primary mt-0.5">{edges.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-3 text-center">
            <p className="text-[11px] text-muted-foreground">Đã hoàn thành</p>
            <p className="text-xl font-bold text-emerald-600 mt-0.5">
              {nodes.filter((n) => n.status === 'completed').length}
            </p>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardContent className="p-3 text-center">
            <p className="text-[11px] text-muted-foreground">Đang tiến hành</p>
            <p className="text-xl font-bold text-blue-600 mt-0.5">
              {nodes.filter((n) => n.status === 'in_progress').length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main View Area */}
      {graphLoading ? (
        <div className="h-[36rem] w-full animate-pulse rounded-2xl bg-muted/40 flex items-center justify-center text-muted-foreground text-sm">
          Đang tải dữ liệu mạng kiến thức...
        </div>
      ) : viewMode === 'graph' ? (
        <div className="relative">
          <GraphCanvas
            nodes={nodes}
            edges={edges}
            onSelectNode={(node) => setSelectedNode(node)}
            selectedNodeId={selectedNode?.id}
          />

          {/* Prompt guide */}
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground px-1">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-blue-600 inline-block" /> Mũi tên liền: Tiên quyết bắt buộc
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t border-dashed border-purple-600 inline-block" /> Mũi tên đứt: Khuyên học
              </span>
            </div>
            <span>Bấm vào một học phần để xem chi tiết & giáo trình</span>
          </div>
        </div>
      ) : (
        /* Table View for accessibility & screening */
        <Card>
          <CardHeader className="py-4">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Table2 className="h-4 w-4" /> Bảng danh mục học phần và quan hệ tiên quyết
            </CardTitle>
            <CardDescription className="text-xs">
              Thứ tự đào tạo chuẩn từ các môn đại cương đến chuyên ngành ứng dụng.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 text-muted-foreground uppercase text-[10px] tracking-wider border-b">
                  <tr>
                    <th className="py-3 px-4">Thứ tự</th>
                    <th className="py-3 px-4">Mã HP</th>
                    <th className="py-3 px-4">Tên học phần</th>
                    <th className="py-3 px-4">Thời lượng</th>
                    <th className="py-3 px-4">Tiến độ</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {nodes.map((n) => (
                    <tr
                      key={n.id}
                      className="hover:bg-muted/20 transition-colors cursor-pointer"
                      onClick={() => setSelectedNode(n)}
                    >
                      <td className="py-3 px-4 font-bold text-muted-foreground">#{n.orderIndex}</td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="font-bold">
                          {n.code}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground">{n.title}</td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {n.totalWeeks} tuần ({n.estimatedHours}h)
                      </td>
                      <td className="py-3 px-4">
                        <div className="w-24 space-y-1">
                          <Progress value={n.progressPercent} className="h-1.5" />
                          <span className="text-[10px] text-muted-foreground">
                            {n.completedItems}/{n.totalItems} ({n.progressPercent}%)
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {n.status === 'completed' && (
                          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px]">
                            Hoàn thành
                          </Badge>
                        )}
                        {n.status === 'in_progress' && (
                          <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/30 text-[10px]">
                            Đang học
                          </Badge>
                        )}
                        {n.status === 'not_started' && (
                          <Badge variant="outline" className="text-muted-foreground text-[10px]">
                            Chưa học
                          </Badge>
                        )}
                        {n.status === 'skipped' && (
                          <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/30 text-[10px]">
                            Miễn giảm
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs px-2 gap-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedNode(n);
                          }}
                        >
                          Chi tiết
                          <ArrowRight className="h-3 w-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Drawer bên phải hiển thị chi tiết khi bấm vào Node */}
      <ModuleDetailDrawer
        node={selectedNode}
        trackCode={activeEnrollment?.trackCode || 'WEB'}
        onClose={() => setSelectedNode(null)}
      />
    </div>
  );
}
