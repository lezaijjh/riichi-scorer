import Link from "next/link";
import { cn } from "@/lib/utils";

export function AppHeader({
  title,
  back = "/",
  right,
  className,
}: {
  title?: React.ReactNode;
  back?: string | null;
  right?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70",
        className,
      )}
    >
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
        {back !== null ? (
          <Link href={back} className="flex items-center gap-2 font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm text-primary-foreground">
              中
            </span>
            <span className="hidden sm:inline">立直麻将算分器</span>
          </Link>
        ) : null}
        {title && <div className="min-w-0 flex-1 truncate font-medium">{title}</div>}
        {!title && <div className="flex-1" />}
        {right}
      </div>
    </header>
  );
}
