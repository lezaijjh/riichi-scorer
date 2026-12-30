const ROOM_PATH = /\/room\/([0-9a-zA-Z]{6})(?:[/?#]|$)/i;

/** Pull a 6-character room code out of a pasted link or raw input. */
export function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(ROOM_PATH);
    if (match) return match[1].toUpperCase();
  } catch {
    // Not an absolute URL; fall through to path / raw matching.
  }
  const pathMatch = trimmed.match(ROOM_PATH);
  if (pathMatch) return pathMatch[1].toUpperCase();
  return trimmed.replace(/[^0-9a-zA-Z]/g, "").toUpperCase().slice(0, 6);
}

export function roomShareUrl(code: string, origin = typeof window === "undefined" ? "" : window.location.origin) {
  return `${origin}/room/${code}`;
}

export const ROOM_SHARE_WARNING = "知道房间码的人都可以改分，请只发给同桌。";
