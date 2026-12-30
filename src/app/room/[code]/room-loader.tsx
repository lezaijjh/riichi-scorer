import { RoomView } from "./room-view";

export async function RoomLoader({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <RoomView code={code.toUpperCase()} />;
}
