import type { Metadata } from "next";
import { CalcView } from "./calc-view";

export const metadata: Metadata = { title: "单局算番 · 立直麻将算分器" };

export default function CalcPage() {
  return <CalcView />;
}
