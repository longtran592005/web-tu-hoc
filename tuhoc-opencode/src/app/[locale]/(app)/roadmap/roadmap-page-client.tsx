'use client';

import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CurriculumRoadmapView } from '@/components/features/curriculum/curriculum-roadmap-view';
import { RoadmapView } from '@/components/features/roadmap/roadmap-view';
import { curriculumService } from '@/services/curriculum.service';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { BookOpen, Compass } from 'lucide-react';
import { useState } from 'react';

export function RoadmapPageClient() {
  const searchParams = useSearchParams();
  const enrollmentId = searchParams.get('enrollmentId') || undefined;
  const weekParam = searchParams.get('week');
  const initialWeekNo = weekParam ? parseInt(weekParam, 10) : 1;

  const [activeTab, setActiveTab] = useState<'curriculum' | 'custom'>('curriculum');

  const { data: overallProgress } = useQuery({
    queryKey: ['curriculum', 'overall-progress'],
    queryFn: () => curriculumService.getMyOverallProgress(),
  });

  // Always render curriculum roadmap as primary view; custom roadmap_paths as secondary tab
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="w-full">
          <div className="flex items-center justify-between border-b pb-3 mb-4">
            <TabsList>
              <TabsTrigger value="curriculum" className="gap-2">
                <BookOpen className="h-4 w-4" /> Lộ trình Chuẩn theo Lĩnh vực (12 Tracks)
              </TabsTrigger>
              <TabsTrigger value="custom" className="gap-2">
                <Compass className="h-4 w-4" /> Ôn lại điểm yếu & Mục tiêu ngắn hạn
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="curriculum">
            <CurriculumRoadmapView 
              initialEnrollmentId={enrollmentId} 
              initialWeekNo={initialWeekNo} 
            />
          </TabsContent>

          <TabsContent value="custom">
            <RoadmapView />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
