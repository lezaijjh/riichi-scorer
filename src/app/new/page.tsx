import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { NewGameForm } from "./new-game-form";

export const metadata: Metadata = { title: "新建对局 · 立直麻将算分器" };

export default function NewGamePage() {
  return (
    <>
      <AppHeader title="新建对局" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6">
        <NewGameForm />
      </main>
    </>
  );
}
