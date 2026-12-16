import {
  actionOwnerLabel,
  retroPublicRoomSchema,
  type RetroNote,
  type RetroRoom,
  type RetroAction,
} from "shared/retrospective";
import {
  retroActionSourceInfo,
  retroSourceAnchor,
} from "./retro-action-source";
import { publicRetro } from "./retro-history";
import {
  retroNoteTargets,
  retroPriorities,
  priorityLabel,
} from "shared/retro-priorities";

function rankedLines(room: RetroRoom, markdown: boolean): string[] {
  const escape = markdown ? escapeMarkdown : (text: string) => text;
  const lines = [
    "",
    markdown ? "## Discussion priorities" : "Discussion priorities",
  ];
  const anchors = new Set(
    markdown
      ? room.actions.flatMap((action) =>
          action.source
            ? [retroActionSourceInfo(room, action.source).anchor]
            : []
        )
      : []
  );
  const fragment = (kind: "group" | "note" | "comment", id: string) => {
    if (!anchors.size) return "";
    const anchor = retroSourceAnchor(room, kind, id);
    return anchors.has(anchor) ? `<a id="${anchor}"></a>` : "";
  };
  for (const target of retroPriorities(room)) {
    const grouped =
      target.notes.length > 1 ? ` · ${target.notes.length} grouped notes` : "";
    lines.push(
      "",
      `${markdown ? "### " : ""}${target.note.stackId ? fragment("group", target.note.stackId) : ""}${priorityLabel(target)} · ${target.voteCount ?? 0} votes${grouped}`,
      ...target.notes.flatMap((note, index) => [
        ...(index > 0 ? ["", "---", ""] : []),
        `${fragment("note", note.id)}${noteText(note, escape)} — ${escape(note.authorName)}`,
      ]),
      "",
      ...target.notes.flatMap((note) =>
        (note.comments ?? []).map(
          (comment) =>
            `- ${fragment("comment", comment.id)}Comment by ${escape(comment.authorName)}${comment.edited ? " (edited)" : ""}: ${escape(comment.text)}`
        )
      )
    );
  }
  return lines;
}

function noteText(note: RetroNote, escape: (value: string) => string) {
  const attachment = note.gif ? ` (GIF: ${escape(note.gif.alt)})` : "";
  return escape(note.text) + attachment;
}

const columns = [
  { id: "went-well", title: "Went well" },
  { id: "improve", title: "To improve" },
  { id: "ideas", title: "Ideas" },
] as const;

function escapeMarkdown(value: string): string {
  // Escape syntax before adding our own HTML line breaks. User HTML and entities
  // remain literal text; newlines cannot create headings, lists, or code blocks.
  return value
    .replace(/[\\`*_{}[\]()#+\-.!|~]/g, "\\$&")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\r\n?|\n/g, "<br>");
}

function laneLines(room: RetroRoom, markdown: boolean): string[] {
  const escape = markdown ? escapeMarkdown : (text: string) => text;
  return columns.flatMap((column) => [
    "",
    `${markdown ? "## " : ""}${column.title}`,
    ...retroNoteTargets({
      notes: room.notes.filter((note) => note.column === column.id),
    }).flatMap(({ notes }) => [
      ...(notes.length > 1 ? [`- Group of ${notes.length} notes`] : []),
      ...notes.map(
        (note) =>
          `${notes.length > 1 ? "  " : ""}- ${noteText(note, escape)} — ${escape(note.authorName)}`
      ),
    ]),
  ]);
}

function actionSourceLine(
  room: RetroRoom,
  action: RetroAction,
  markdown: boolean
): string {
  if (!action.source) return "";
  const { label, anchor, removed } = retroActionSourceInfo(room, action.source);
  const text = markdown ? escapeMarkdown(label) : label;
  const linked = markdown && anchor ? `[${text}](#${anchor})` : text;
  return ` · Source: ${linked}${removed ? ` (${removed} removed)` : ""}`;
}

export function roomAsMarkdown(
  room: RetroRoom,
  viewerId?: string | null
): string {
  const snapshot = retroPublicRoomSchema.parse(publicRetro(room, viewerId));
  const lines = [
    `# ${escapeMarkdown(snapshot.title)}`,
    "",
    `- Room: ${escapeMarkdown(snapshot.code)}`,
    `- Phase: ${escapeMarkdown(snapshot.phase)}`,
    `- Expires: ${new Date(snapshot.expiresAt).toISOString()}`,
    ...(snapshot.closedAt !== null
      ? [`- Completed: ${new Date(snapshot.closedAt).toISOString()}`]
      : []),
    "",
    "## Participants",
    ...snapshot.members.map(
      (member) =>
        `- ${escapeMarkdown(member.name)}${member.moderator ? " (moderator)" : ""}`
    ),
  ];
  if (snapshot.phase === "discuss" || snapshot.phase === "closed") {
    lines.push(...rankedLines(snapshot, true));
  } else {
    lines.push(...laneLines(snapshot, true));
  }
  lines.push(
    "",
    "## Action items",
    ...snapshot.actions.map(
      (action) =>
        `- [${action.done ? "x" : " "}] ${escapeMarkdown(action.text)} — Owner: ${escapeMarkdown(actionOwnerLabel(action.owner))}${actionSourceLine(snapshot, action, true)}`
    )
  );
  return `${lines.join("\n")}\n`;
}

export function roomAsText(room: RetroRoom, viewerId?: string | null): string {
  const snapshot = retroPublicRoomSchema.parse(publicRetro(room, viewerId));
  const lines = [
    snapshot.title,
    `Room: ${snapshot.code} | Phase: ${snapshot.phase}`,
    `Expires: ${new Date(snapshot.expiresAt).toISOString()}`,
    ...(snapshot.closedAt !== null
      ? [`Completed: ${new Date(snapshot.closedAt).toISOString()}`]
      : []),
    "",
    "People",
    ...snapshot.members.map(
      (member) => `- ${member.name}${member.moderator ? " (moderator)" : ""}`
    ),
  ];
  if (snapshot.phase === "discuss" || snapshot.phase === "closed") {
    lines.push(...rankedLines(snapshot, false));
  } else {
    lines.push(...laneLines(snapshot, false));
  }
  lines.push(
    "",
    "Action items",
    ...snapshot.actions.map(
      (action) =>
        `- [${action.done ? "x" : " "}] ${action.text} — ${actionOwnerLabel(action.owner)}${actionSourceLine(snapshot, action, false)}`
    )
  );
  return lines.join("\n");
}
