import type { Metadata } from "next";
import { Suspense } from "react";
import { RoomLoader } from "./room-loader";

export const metadata: Metadata = { title: "对局 · 立直麻将算分器" };

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center px-4 text-sm text-muted-foreground">正在进入房间…</main>
      }
    >
      <RoomLoader params={params} />
    </Suspense>
  );
}
