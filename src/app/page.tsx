import { Calculator, Camera, Smartphone, Users } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { JoinRoomForm, RecentRooms } from "./home-client";

export default function Home() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16">
        <section className="relative mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-900 to-emerald-950 px-6 py-10 text-emerald-50 sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute -right-6 -bottom-10 hidden gap-2 opacity-90 sm:flex">
            {["1z", "5z", "6z", "7z"].map((t, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={t}
                src={`/tiles/${t}.svg`}
                alt=""
                className="w-16 rounded-lg border border-stone-300 bg-[#fdfbf4] p-1.5 shadow-lg"
                style={{ transform: `rotate(${-8 + i * 6}deg) translateY(${i % 2 ? 10 : 0}px)` }}
              />
            ))}
          </div>
          <h1 className="max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">拍一张照，番符点数自动算好</h1>
          <p className="mt-3 max-w-lg text-emerald-100/85">
            日本立直麻将算分器：拍照识别手牌，自动判定役种、计算符数与点数；整桌人用各自的手机同步记分，本场、立直棒、流局罚符和终局马点全部自动处理。
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/new" className={cn(buttonVariants({ size: "lg" }), "bg-amber-400 text-emerald-950 hover:bg-amber-300")}>
              <Users />
              新建对局
            </Link>
            <Link
              href="/calc"
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "border-emerald-50/30 bg-transparent text-emerald-50 hover:bg-emerald-50/10 hover:text-emerald-50",
              )}
            >
              <Calculator />
              单局算番
            </Link>
          </div>
        </section>

        <div className="mt-8 grid gap-6 md:grid-cols-[1fr_1fr]">
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">加入对局</h2>
            <p className="mt-1 text-sm text-muted-foreground">输入同桌开局时显示的 6 位房间码，即可在自己的手机上看分、记分。</p>
            <JoinRoomForm />
          </section>
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">最近的对局</h2>
            <RecentRooms />
          </section>
        </div>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: Camera,
              title: "拍照识别",
              body: "手牌横排摆好，和了牌稍微隔开，副露放在右侧。选完图后可以框选要识别的区域。识别在手机本地完成，照片不会上传。",
            },
            {
              icon: Calculator,
              title: "完整役种与符数",
              body: "覆盖全部常见役与役满，自动比较多种拆牌取最高分，附符数明细方便核对。",
            },
            {
              icon: Smartphone,
              title: "多人同步记分",
              body: "四麻、三麻，东风或半庄。任何人记一笔，全桌手机几秒内同步，记错可以删除重算。",
            },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-2xl border bg-card p-5">
              <Icon className="size-5 text-primary" />
              <h3 className="mt-3 font-medium">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
