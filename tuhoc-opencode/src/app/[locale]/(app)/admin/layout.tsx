'use client';

import { ReactNode } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { ForbiddenView } from '@/components/common/forbidden-view';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, initialized } = useAuth();

  if (!initialized) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (user?.role !== 'admin') {
    return <ForbiddenView />;
  }

  return <>{children}</>;
}
