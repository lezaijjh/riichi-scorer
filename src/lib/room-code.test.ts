import { describe, expect, it } from "vitest";
import { extractRoomCode, roomShareUrl } from "./room-code";

describe("extractRoomCode", () => {
  it("accepts a bare 6-character code and partial typing", () => {
    expect(extractRoomCode("c6njdj")).toBe("C6NJDJ");
    expect(extractRoomCode("  C6NJ  ")).toBe("C6NJ");
    expect(extractRoomCode("C6-NJ-DJ")).toBe("C6NJDJ");
  });

  it("reads the code from a full room URL or path", () => {
    expect(extractRoomCode("http://127.0.0.1:3000/room/C6NJDJ")).toBe("C6NJDJ");
    expect(extractRoomCode("https://example.com/room/c6njdj/")).toBe("C6NJDJ");
    expect(extractRoomCode("/room/C6NJDJ")).toBe("C6NJDJ");
    expect(extractRoomCode("room/C6NJDJ")).toBe("C6NJDJ");
  });

  it("reads the code from pasted text that contains a room link", () => {
    expect(extractRoomCode("请加入 http://127.0.0.1:3000/room/C6NJDJ 谢谢")).toBe("C6NJDJ");
  });

  it("does not invent a code from unrelated links or sentences", () => {
    expect(extractRoomCode("https://example.com/not-a-room")).toBe("");
    expect(extractRoomCode("https://example.com/room/ABC")).toBe("");
    expect(extractRoomCode("今晚打牌吗")).toBe("");
  });
});

describe("roomShareUrl", () => {
  it("points at the room page", () => {
    expect(roomShareUrl("C6NJDJ", "http://127.0.0.1:3000")).toBe("http://127.0.0.1:3000/room/C6NJDJ");
  });
});
