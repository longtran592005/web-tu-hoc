'use client';

import { useEffect, useState } from 'react';

/** true sau khi component đã mount ở client (tránh lệch hydration). */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
