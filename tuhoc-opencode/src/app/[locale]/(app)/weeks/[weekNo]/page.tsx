'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { CurriculumRoadmapView } from '@/components/features/curriculum/curriculum-roadmap-view';

export default function WeekDirectPage() {
  const params = useParams();
  const weekNoParam = params?.weekNo as string;
  const initialWeekNo = weekNoParam ? parseInt(weekNoParam, 10) || 1 : 1;

  return (
    <div className="space-y-6">
      <CurriculumRoadmapView initialWeekNo={initialWeekNo} />
    </div>
  );
}
