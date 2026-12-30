"use client";

import { usePathname } from "next/navigation";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/room/")) return null;
  return (
    <footer className="mt-auto border-t px-4 pt-4 pb-28 text-center text-xs text-muted-foreground">
      本程序以 AGPL-3.0 开源。
      <a
        href="https://github.com/lezaijjh/riichi-scorer"
        className="ml-1 underline underline-offset-4 hover:text-foreground"
      >
        获取源码
      </a>
    </footer>
  );
}
