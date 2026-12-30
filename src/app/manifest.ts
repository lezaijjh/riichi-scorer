import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "立直麻将算分器",
    short_name: "麻将算分",
    description: "拍照识别手牌自动算番，三人/四人麻将多设备同步记分。",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f4ec",
    theme_color: "#1f6f52",
    lang: "zh-CN",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
