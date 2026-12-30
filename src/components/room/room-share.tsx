"use client";

import { Check, Copy, Link2, QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROOM_SHARE_WARNING, roomShareUrl } from "@/lib/room-code";

export function RoomShare({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const link = roomShareUrl(code);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void QRCode.toDataURL(link, { margin: 1, width: 240 }).then((url) => {
      if (!cancelled) setQr(url);
    });
    return () => {
      cancelled = true;
    };
  }, [open, link]);

  async function copy(kind: "code" | "link") {
    const text = kind === "code" ? code : link;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      toast.success(kind === "code" ? `已复制房间码。${ROOM_SHARE_WARNING}` : `已复制房间链接。${ROOM_SHARE_WARNING}`);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.info(kind === "code" ? `房间码：${code}。${ROOM_SHARE_WARNING}` : `${link}。${ROOM_SHARE_WARNING}`);
    }
  }

  return (
    <>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => void copy("code")}
          className="flex items-center gap-1.5 font-mono tracking-[0.25em]"
        >
          {code}
          {copied === "code" ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-3.5 text-muted-foreground" />}
        </button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="分享房间" onClick={() => setOpen(true)}>
          <QrCode />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>分享给同桌</DialogTitle>
            <DialogDescription>{ROOM_SHARE_WARNING}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt={`房间 ${code} 的二维码`} className="size-48 rounded-lg border bg-white p-2" />
            ) : (
              <div className="size-48 animate-pulse rounded-lg bg-muted" />
            )}
            <p className="font-mono text-lg tracking-[0.25em]">{code}</p>
            <p className="break-all text-center text-xs text-muted-foreground">{link}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => void copy("code")}>
              <Copy />
              复制房间码
            </Button>
            <Button type="button" onClick={() => void copy("link")}>
              <Link2 />
              复制链接
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
