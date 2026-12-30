import Link from "next/link";
import { cn } from "@/lib/utils";

export function AppHeader({
  title,
  back = "/",
  brand = "link",
  right,
  className,
}: {
  title?: React.ReactNode;
  back?: string | null;
  /** Room pages keep the mark visible without treating it as a home link. */
  brand?: "link" | "static";
  right?: React.ReactNode;
  className?: string;
}) {
  const mark = (
    <>
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm text-primary-foreground">
        中
      </span>
      <span className="hidden sm:inline">立直麻将算分器</span>
    </>
  );

  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70",
        className,
      )}
    >
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
        {brand === "static" ? (
          <div className="flex items-center gap-2 font-semibold" aria-label="立直麻将算分器">
            {mark}
          </div>
        ) : back !== null ? (
          <Link href={back} className="flex items-center gap-2 font-semibold">
            {mark}
          </Link>
        ) : null}
        {title && <div className="min-w-0 flex-1 truncate font-medium">{title}</div>}
        {!title && <div className="flex-1" />}
        {right}
      </div>
    </header>
  );
}
