'use client';

import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import { toast } from 'sonner';

/** Chuyển hướng các route cũ đã ẩn khỏi sidebar về Tổng quan kèm thông báo. */
export function HiddenNavRedirect({ label }: { label: string }) {
  const router = useRouter();
  useEffect(() => {
    toast.info(`Mục "${label}" hiện tạm ẩn khỏi menu điều hướng; đã chuyển về Tổng quan.`);
    router.replace('/dashboard');
  }, [label, router]);
  return null;
}
