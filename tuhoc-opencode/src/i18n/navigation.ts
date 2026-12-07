import React from 'react';
import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

const nav = createNavigation(routing);

export const redirect = nav.redirect;
export const usePathname = nav.usePathname;
export const useRouter = nav.useRouter;
export const getPathname = nav.getPathname;

const BaseLink = nav.Link;

/**
 * Link có nhận biết ngôn ngữ với prefetch={false} mặc định để tránh tải trước
 * hàng chục routes và hàng chục JS chunks khi vừa vào trang.
 */
export const Link: typeof BaseLink = React.forwardRef((props: any, ref: any) => {
  return React.createElement(BaseLink, { prefetch: false, ...props, ref } as any);
}) as any;
Link.displayName = 'I18nLink';

