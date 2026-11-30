import type { RetroActionSource, RetroRoom } from "shared/retrospective";

export function retroSourceAnchor(
  room: Pick<RetroRoom, "code" | "expiresAt">,
  kind: RetroActionSource["kind"],
  id: string
): string {
  // Encode arbitrary legacy IDs into valid HTML and Markdown fragment names.
  const encoded = Array.from(new TextEncoder().encode(id), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return `retro-${room.code}-${room.expiresAt}-${kind}-${encoded}`;
}

export function retroActionSourceInfo(
  room: RetroRoom,
  source: RetroActionSource
): { label: string; anchor?: string; removed?: "comment" | "group" | "note" } {
  if (source.kind === "comment") {
    const note = room.notes.find((item) => item.id === source.noteId);
    const commentExists = note?.comments?.some((item) => item.id === source.id);
    return {
      label: `Comment by ${source.authorName} on ${source.label}`,
      ...(commentExists
        ? { anchor: retroSourceAnchor(room, "comment", source.id) }
        : note
          ? {
              anchor: retroSourceAnchor(room, "note", note.id),
              removed: "comment",
            }
          : { removed: "note" }),
    };
  }

  const exists = room.notes.some((note) =>
    source.kind === "group" ? note.stackId === source.id : note.id === source.id
  );
  return {
    label: `${source.kind === "group" ? "Group" : "Note"}: ${source.label}`,
    ...(exists
      ? { anchor: retroSourceAnchor(room, source.kind, source.id) }
      : { removed: source.kind }),
  };
}
