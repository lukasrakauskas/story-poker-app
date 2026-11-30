import { createRoomMetadata } from "../../lib/site-metadata";
import RoomOrJoin from "./room-or-join";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ room: string }>;
}) {
  return createRoomMetadata("poker", (await params).room);
}

export default async function RoomPage({
  params,
}: {
  params: Promise<{ room: string }>;
}) {
  return <RoomOrJoin room={(await params).room} />;
}
