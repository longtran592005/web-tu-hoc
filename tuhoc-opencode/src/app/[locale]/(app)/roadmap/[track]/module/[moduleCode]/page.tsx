'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  Link as LinkIcon,
  Sparkles,
  Video,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { curriculumService } from '@/services/curriculum.service';
import type { ModuleResourceItem, ResourceSetItem } from '@/types/curriculum';

export default function ModuleResourcesPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const track = (params?.track as string) || 'web';
  const moduleCode = (params?.moduleCode as string) || '';

  const { data: moduleData, isLoading, error } = useQuery({
    queryKey: ['curriculum-module-resources', moduleCode],
    queryFn: () => curriculumService.getModuleResources(moduleCode),
    enabled: Boolean(moduleCode),
  });

  const { data: enrollments = [] } = useQuery({
    queryKey: ['curriculum', 'enrollments'],
    queryFn: () => curriculumService.getMyEnrollments(),
  });

  const activeEnrollment =
    enrollments.find((e) => e.trackCode?.toLowerCase() === track.toLowerCase()) ||
    enrollments[0];
  const enrollmentId = activeEnrollment?.id || 'enr_web_sample';

  const { data: userPrefs } = useQuery({
    queryKey: ['curriculum', 'user-prefs', enrollmentId, moduleCode],
    queryFn: () => curriculumService.getUserModulePreferences(enrollmentId, moduleCode),
    enabled: Boolean(enrollmentId && moduleCode),
  });

  const updatePrefMutation = useMutation({
    mutationFn: (payload: { videoSetId?: string | null; textbookSetId?: string | null }) =>
      curriculumService.updateUserModulePreferences(enrollmentId, moduleCode, payload),
    onSuccess: () => {
      toast.success('Đã cập nhật nguồn học liệu ưu tiên cho môn học!');
      queryClient.invalidateQueries({ queryKey: ['curriculum-module-resources', moduleCode] });
      queryClient.invalidateQueries({ queryKey: ['curriculum', 'user-prefs', enrollmentId, moduleCode] });
      queryClient.invalidateQueries({ queryKey: ['curriculum', 'week-detail'] });
    },
    onError: () => {
      toast.error('Không thể cập nhật lựa chọn nguồn học');
    },
  });

  const videoSets = moduleData?.sets?.filter((s) => s.kind === 'video_series') || [];
  const textbookSets =
    moduleData?.sets?.filter(
      (s) => s.kind === 'textbook' || s.kind === 'system_textbook' || s.kind === 'docs'
    ) || [];

  const activeVideoId =
    userPrefs?.videoSetId || videoSets.find((s) => s.isDefault)?.id || videoSets[0]?.id;
  const activeTextbookId =
    userPrefs?.textbookSetId || textbookSets.find((s) => s.isDefault)?.id || textbookSets[0]?.id;

  const textbooks = moduleData?.resources?.filter((r) => r.kind === 'textbook') || [];
  const playlists = moduleData?.resources?.filter((r) => r.kind === 'video_playlist') || [];
  const docs = moduleData?.resources?.filter((r) => r.kind === 'doc' || r.kind === 'cheatsheet') || [];

  const getKindBadge = (kind: string) => {
    switch (kind) {
      case 'textbook':
        return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/30">Giáo trình chuẩn</Badge>;
      case 'video_playlist':
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/30">Video bài giảng</Badge>;
      case 'doc':
        return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30">Tài liệu kỹ thuật</Badge>;
      case 'cheatsheet':
        return <Badge className="bg-purple-500/10 text-purple-600 border-purple-500/30">Bảng tra cứu</Badge>;
      default:
        return <Badge variant="outline">{kind}</Badge>;
    }
  };

  const renderSetCard = (set: ResourceSetItem, isVideo: boolean) => {
    const isSelected = isVideo ? set.id === activeVideoId : set.id === activeTextbookId;
    const isSystem = set.kind === 'system_textbook';
    const isOfficial =
      set.isDefault ||
      isSystem ||
      set.publisher?.includes('ĐHQG') ||
      set.publisher?.includes('Official') ||
      set.publisher?.includes('LearnCpp');
    const durationHours = Math.floor((set.totalDurationSeconds || 0) / 3600);
    const durationMinutes = Math.round(((set.totalDurationSeconds || 0) % 3600) / 60);

    return (
      <Card
        key={set.id}
        data-testid={`resource-set-card-${set.id}`}
        className={`relative transition-all border-2 flex flex-col justify-between ${
          isSelected
            ? 'border-primary bg-primary/[0.03] shadow-md ring-1 ring-primary/20'
            : 'border-border/60 hover:border-border hover:shadow-sm'
        }`}
      >
        <CardContent className="p-4 sm:p-5 flex flex-col justify-between gap-4 h-full">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {isSystem ? (
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 font-semibold gap-1 text-[11px]">
                    <Sparkles className="h-3 w-3" /> Giáo trình hệ thống
                  </Badge>
                ) : isOfficial ? (
                  <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30 font-semibold text-[11px]">
                    Chính thống
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground text-[11px]">
                    Cộng đồng
                  </Badge>
                )}
                <Badge variant="secondary" className="text-[10px] uppercase font-bold">
                  {set.language}
                </Badge>
                <Badge variant="outline" className="text-[10px]">
                  {set.level === 'beginner' ? 'Cơ bản' : set.level === 'intermediate' ? 'Trung cấp' : 'Nâng cao'}
                </Badge>
              </div>
              {isSelected && (
                <Badge className="bg-emerald-600 text-white font-medium text-[11px] gap-1 shadow-sm">
                  <CheckCircle2 className="h-3 w-3" /> Đang dùng
                </Badge>
              )}
            </div>

            <div>
              <h4 className="font-bold text-base text-foreground leading-snug">{set.title}</h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Tác giả / Kênh: <span className="font-medium text-foreground/80">{set.creator}</span>
                {set.publisher && ` • ${set.publisher}`}
              </p>
            </div>

            {set.qualityNote && (
              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                {set.qualityNote}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-1 border-t border-dashed">
              <span>📚 {set.numUnits} {isVideo ? 'bài giảng' : 'chương'}</span>
              {set.totalDurationSeconds > 0 && (
                <span>⏱️ {durationHours > 0 ? `${durationHours}h ` : ''}{durationMinutes}m</span>
              )}
              {set.license && <span>⚖️ {set.license}</span>}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t mt-2">
            {set.url && (
              <Button asChild size="sm" variant="ghost" className="h-8 text-xs px-2 text-muted-foreground hover:text-foreground">
                <a href={set.url} target="_blank" rel="noreferrer">
                  Mở nguồn gốc
                  <ExternalLink className="h-3 w-3 ml-1" />
                </a>
              </Button>
            )}

            {isSelected ? (
              <Button
                size="sm"
                variant="outline"
                disabled
                className="h-8 text-xs font-semibold gap-1 text-emerald-600 border-emerald-500/30 ml-auto"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Đang dùng
              </Button>
            ) : (
              <Button
                size="sm"
                variant="default"
                className="h-8 text-xs font-semibold gap-1 ml-auto"
                disabled={updatePrefMutation.isPending}
                onClick={() => {
                  if (isVideo) {
                    updatePrefMutation.mutate({ videoSetId: set.id });
                  } else {
                    updatePrefMutation.mutate({ textbookSetId: set.id });
                  }
                }}
              >
                Dùng nguồn này
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderResourceCard = (res: ModuleResourceItem) => (
    <Card key={res.id} className="transition-all hover:border-primary/50">
      <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {getKindBadge(res.kind)}
            <Badge variant="secondary" className="text-[10px]">
              {res.language.toUpperCase()}
            </Badge>
            <span className="text-xs text-muted-foreground">{res.license}</span>
          </div>
          <h4 className="font-semibold text-foreground text-sm pt-1">{res.title}</h4>
          {res.author && (
            <p className="text-xs text-muted-foreground">Tác giả / NXB: {res.author}</p>
          )}
        </div>
        <Button asChild size="sm" variant="outline" className="gap-1 text-xs shrink-0">
          <a href={res.url} target="_blank" rel="noreferrer">
            Mở tài liệu
            <ExternalLink className="h-3 w-3 ml-1" />
          </a>
        </Button>
      </CardContent>
    </Card>
  );

  if (isLoading) {
    return (
      <div className="space-y-4 py-8 max-w-5xl mx-auto px-4">
        <div className="h-8 w-48 bg-muted animate-pulse rounded" />
        <div className="h-24 bg-muted animate-pulse rounded-lg" />
        <div className="h-64 bg-muted animate-pulse rounded-lg" />
      </div>
    );
  }

  if (error || !moduleData) {
    return (
      <div className="text-center py-12 max-w-xl mx-auto space-y-4 px-4">
        <h2 className="text-lg font-semibold text-destructive">Không tìm thấy tài liệu học phần</h2>
        <p className="text-sm text-muted-foreground">
          Không thể tải dữ liệu học liệu cho mã học phần <code>{moduleCode}</code>.
        </p>
        <Button onClick={() => router.back()} variant="outline" size="sm">
          <ArrowLeft className="h-4 w-4 mr-1" /> Quay lại lộ trình
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Button
          onClick={() => router.back()}
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Lộ trình học
        </Button>
        <span>/</span>
        <span className="font-medium text-foreground">{moduleData.moduleCode}</span>
      </div>

      <div className="bg-gradient-to-r from-blue-500/10 via-purple-500/10 to-transparent p-6 rounded-2xl border space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-blue-600 text-white hover:bg-blue-700">
            {moduleData.moduleCode}
          </Badge>
          <Badge variant="outline" className="text-xs">
            Thời lượng: {moduleData.totalWeeks} tuần học
          </Badge>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {moduleData.moduleTitle}
        </h1>
        {moduleData.description && (
          <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
            {moduleData.description}
          </p>
        )}
      </div>

      {/* THẺ CHỌN CÁCH HỌC MÔN NÀY (CUR-6) */}
      <Card className="border-primary/30 shadow-sm overflow-hidden" data-testid="learning-preference-card">
        <CardHeader className="bg-muted/40 border-b pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                Chọn cách học môn này
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Cá nhân hóa nguồn học theo sở thích: chọn chuỗi video yêu thích và giáo trình đọc tương ứng
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <Tabs defaultValue="videos" className="space-y-4">
            <TabsList className="bg-muted/70 p-1">
              <TabsTrigger value="videos" className="gap-2 text-xs">
                <Video className="h-3.5 w-3.5" />
                Video bài giảng ({videoSets.length})
              </TabsTrigger>
              <TabsTrigger value="textbooks" className="gap-2 text-xs">
                <BookOpen className="h-3.5 w-3.5" />
                Giáo trình & Tài liệu ({textbookSets.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="videos" className="space-y-3 pt-1">
              {videoSets.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  Chưa có chuỗi video đa nguồn cho môn học này.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {videoSets.map((s) => renderSetCard(s, true))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="textbooks" className="space-y-3 pt-1">
              {textbookSets.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  Chưa có giáo trình đa nguồn cho môn học này.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {textbookSets.map((s) => renderSetCard(s, false))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Prerequisites section */}
      {moduleData.prerequisites && moduleData.prerequisites.length > 0 && (
        <Card>
          <CardHeader className="py-3 px-4">
            <CardTitle className="text-xs uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-2">
              <Layers className="h-4 w-4" /> Kiến thức nền tảng / Môn tiên quyết
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 flex flex-wrap gap-2">
            {moduleData.prerequisites.map((p, idx) => (
              <Badge
                key={idx}
                variant={p.kind === 'requires' ? 'default' : 'secondary'}
                className="text-xs py-1 px-2.5 flex items-center gap-1.5"
              >
                <span>{p.fromModuleCode}: {p.fromModuleTitle}</span>
                <span className="text-[10px] opacity-75">
                  ({p.kind === 'requires' ? 'Bắt buộc' : 'Khuyến khích'})
                </span>
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      {/* All resources fallback list */}
      {moduleData.resources && moduleData.resources.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <FileText className="h-4 w-4" /> Toàn bộ tài liệu tham khảo bổ trợ
          </h3>
          <div className="space-y-2">
            {moduleData.resources.map(renderResourceCard)}
          </div>
        </div>
      )}
    </div>
  );
}
