const ROOM_IN_TEXT = /(?:^|[^0-9a-zA-Z])\/?room\/([0-9a-zA-Z]{6})(?![0-9a-zA-Z])/i;
const BARE_CODE = /^[0-9a-zA-Z]{1,6}$/;

function codeFromRoomPath(value: string): string {
  const match = value.match(ROOM_IN_TEXT);
  return match ? match[1].toUpperCase() : "";
}

/** Pull a 6-character room code out of a pasted link or raw input. */
export function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  try {
    const url = new URL(trimmed);
    return codeFromRoomPath(url.pathname) || codeFromRoomPath(trimmed);
  } catch {
    // Not an absolute URL; fall through to path / raw matching.
  }

  const embedded = codeFromRoomPath(trimmed);
  if (embedded) return embedded;

  const compact = trimmed.replace(/[\s-]/g, "");
  if (BARE_CODE.test(compact)) return compact.toUpperCase();

  // Do not turn unrelated links or sentences into a 6-character code.
  return "";
}

export function roomShareUrl(code: string, origin = typeof window === "undefined" ? "" : window.location.origin) {
  return `${origin}/room/${code}`;
}

export const ROOM_SHARE_WARNING = "知道房间码的人都可以改分，请只发给同桌。";
