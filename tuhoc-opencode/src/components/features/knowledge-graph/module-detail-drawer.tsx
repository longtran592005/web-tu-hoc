'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Loader,
  PlayCircle,
  X,
} from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { curriculumService } from '@/services/curriculum.service';
import type { EnrollmentGraphNode } from '@/types/curriculum';

interface ModuleDetailDrawerProps {
  node: EnrollmentGraphNode | null;
  trackCode: string;
  onClose: () => void;
}

export function ModuleDetailDrawer({ node, trackCode, onClose }: ModuleDetailDrawerProps) {
  const { data: moduleData, isLoading } = useQuery({
    queryKey: ['curriculum-module-resources', node?.code],
    queryFn: () => curriculumService.getModuleResources(node!.code),
    enabled: Boolean(node?.code),
  });

  if (!node) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-background border-l shadow-2xl p-6 overflow-y-auto flex flex-col justify-between animate-in slide-in-from-right duration-200">
      <div className="space-y-5">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge className="bg-primary text-primary-foreground font-bold px-2 py-0.5 text-xs">
              {node.code}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Thứ tự: #{node.orderIndex}
            </span>
          </div>
          <Button
            onClick={onClose}
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0 rounded-full"
            aria-label="Đóng bảng chi tiết"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Title & Status */}
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-foreground leading-snug">
            {node.title}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {node.status === 'completed' && (
              <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-xs gap-1">
                <CheckCircle2 className="h-3 w-3" /> Đã hoàn thành (100%)
              </Badge>
            )}
            {node.status === 'in_progress' && (
              <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/30 text-xs gap-1">
                <Loader className="h-3 w-3 animate-spin" /> Đang học ({node.progressPercent}%)
              </Badge>
            )}
            {node.status === 'not_started' && (
              <Badge variant="outline" className="text-muted-foreground text-xs">
                Chưa bắt đầu
              </Badge>
            )}
            {node.status === 'skipped' && (
              <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/30 text-xs">
                Miễn giảm kiểm tra đầu vào
              </Badge>
            )}
            <Badge variant="secondary" className="text-xs">
              {node.totalWeeks} tuần · {node.estimatedHours} giờ học
            </Badge>
          </div>

          {node.totalItems > 0 && (
            <div className="pt-2 space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Tiến độ học phần</span>
                <span className="font-semibold text-foreground">
                  {node.completedItems}/{node.totalItems} mục ({node.progressPercent}%)
                </span>
              </div>
              <Progress value={node.progressPercent} className="h-2" />
            </div>
          )}
        </div>

        <Separator />

        {/* Description */}
        {node.description && (
          <div className="space-y-1">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Mục tiêu học phần
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {node.description}
            </p>
          </div>
        )}

        {/* Prerequisites */}
        {moduleData?.prerequisites && moduleData.prerequisites.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" /> Môn tiên quyết
            </h4>
            <div className="space-y-1.5">
              {moduleData.prerequisites.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2 rounded-lg border text-xs bg-muted/20"
                >
                  <span className="font-semibold text-foreground">
                    {p.fromModuleCode}: {p.fromModuleTitle}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {p.kind === 'requires' ? 'Bắt buộc' : 'Khuyên học'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Official Resources */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" /> Học liệu chuẩn
            </h4>
            <Button asChild variant="link" size="sm" className="h-6 p-0 text-xs text-primary">
              <Link href={`/roadmap/${encodeURIComponent(trackCode.toLowerCase())}/module/${encodeURIComponent(node.code)}`}>
                Xem tất cả ({moduleData?.resources?.length || 0})
              </Link>
            </Button>
          </div>

          {isLoading ? (
            <div className="space-y-2">
              <div className="h-14 bg-muted animate-pulse rounded-lg" />
              <div className="h-14 bg-muted animate-pulse rounded-lg" />
            </div>
          ) : moduleData?.resources && moduleData.resources.length > 0 ? (
            <div className="space-y-2">
              {moduleData.resources.slice(0, 3).map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs hover:border-primary/40 transition-colors"
                >
                  <div className="space-y-0.5 overflow-hidden">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[9px] px-1 py-0">
                        {r.kind === 'textbook'
                          ? 'Giáo trình'
                          : r.kind === 'video_playlist'
                          ? 'Video'
                          : 'Docs'}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground uppercase">
                        {r.language}
                      </span>
                    </div>
                    <p className="font-medium text-foreground truncate">{r.title}</p>
                  </div>
                  <Button asChild size="sm" variant="ghost" className="h-7 w-7 p-0 shrink-0">
                    <a href={r.url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5 text-primary" />
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-2 text-center">
              Chưa có danh mục học liệu ngoài.
            </p>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="pt-6 border-t mt-6 space-y-2">
        <Button asChild className="w-full gap-2">
          <Link href="/roadmap">
            Vào học ngay trên Lộ trình
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button asChild variant="outline" className="w-full gap-1.5 text-xs">
          <Link href={`/roadmap/${encodeURIComponent(trackCode.toLowerCase())}/module/${encodeURIComponent(node.code)}`}>
            Chi tiết toàn bộ tài liệu môn học
            <ExternalLink className="h-3 w-3" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
