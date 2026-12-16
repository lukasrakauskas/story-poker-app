"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import {
  priorityLabel,
  retroNoteTargets,
  retroPriorities,
} from "shared/retro-priorities";
import type {
  RetroColumn,
  RetroGif,
  RetroNote,
  RetroRoom,
} from "shared/retrospective";
import type { RetroSession } from "../../../hooks/use-retro-socket";
import { ThumbsUp } from "lucide-react";
import { Button } from "ui/components/button";
import { Label } from "ui/components/label";
import { Badge } from "ui/components/badge";
import { Textarea } from "ui/components/textarea";
import { retroSourceAnchor } from "../../../lib/retro-action-source";
import { submitOnModifierEnter } from "../../../lib/submit-shortcut";
import { LinkedActionEditor } from "./linked-action-editor";
import { NoteComments } from "./note-comments";
import { NoteSeparator } from "./note-separator";
import { ItemActions } from "./item-actions";
import { NoteGif, NoteGifDraft } from "./note-gif";
import { GifPicker } from "./gif-picker";

export const columns: {
  id: RetroColumn;
  title: string;
  prompt: string;
  accent: string;
}[] = [
  {
    id: "went-well",
    title: "Went well",
    prompt: "What should we celebrate or keep doing?",
    accent: "border-t-emerald-500",
  },
  {
    id: "improve",
    title: "To improve",
    prompt: "What slowed us down or could be better?",
    accent: "border-t-amber-500",
  },
  {
    id: "ideas",
    title: "Ideas",
    prompt: "What could we try next time?",
    accent: "border-t-sky-500",
  },
];

type BoardProps = {
  room: RetroRoom;
  selfId: string | null;
  disabled: boolean;
  send: RetroSession["send"];
  onDraftChange?: (column: RetroColumn, hasDraft: boolean) => void;
};

export function NoteBoard({
  room,
  selfId,
  disabled,
  send,
  onDraftChange,
}: BoardProps) {
  const remaining = Math.max(
    0,
    3 - room.notes.filter((note) => note.votedBySelf).length
  );
  if (room.phase === "discuss" || room.phase === "closed") {
    const ranked = retroPriorities(room);
    return (
      <section aria-label="Discussion priorities">
        {ranked.length ? (
          <ol className="space-y-3">
            {ranked.map((target) => (
              <li key={target.id}>
                <TargetCard
                  notes={target.notes}
                  rank={target}
                  room={room}
                  selfId={selfId}
                  disabled={disabled}
                  send={send}
                  remaining={remaining}
                />
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
            No notes were added. You can still capture action items.
          </p>
        )}
      </section>
    );
  }
  return (
    <section
      aria-label="Retrospective notes"
      className="grid items-start gap-4 lg:grid-cols-3"
    >
      {columns.map((column) => {
        const notes = room.notes.filter((note) => note.column === column.id);
        return (
          <section
            key={column.id}
            aria-labelledby={`heading-${column.id}`}
            className={`min-w-0 space-y-3 rounded-lg border border-t-4 bg-muted/30 p-3 ${column.accent}`}
          >
            <div className="space-y-1">
              <h2 id={`heading-${column.id}`} className="font-semibold">
                {column.title}{" "}
                <Badge variant="secondary" size="count" className="ml-1">
                  {notes.length}
                </Badge>
              </h2>
              {room.phase === "write" && (
                <p className="text-sm text-muted-foreground">{column.prompt}</p>
              )}
            </div>
            {room.phase === "write" && (
              <AddNote
                column={column.id}
                disabled={disabled}
                send={send}
                onDraftChange={onDraftChange}
              />
            )}
            {room.phase === "write"
              ? notes.map((note) => (
                  <NoteCard
                    key={note.id}
                    note={note}
                    selfId={selfId}
                    disabled={disabled}
                    send={send}
                  />
                ))
              : retroNoteTargets({ notes }).map((target) => (
                  <TargetCard
                    key={target.id}
                    notes={target.notes}
                    room={room}
                    selfId={selfId}
                    disabled={disabled}
                    send={send}
                    remaining={remaining}
                  />
                ))}
            {!notes.length && room.phase !== "write" && (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                No notes in this column.
              </p>
            )}
          </section>
        );
      })}
    </section>
  );
}

function AddNote({
  column,
  disabled,
  send,
  onDraftChange,
}: {
  column: RetroColumn;
  disabled: boolean;
  send: RetroSession["send"];
  onDraftChange?: (column: RetroColumn, hasDraft: boolean) => void;
}) {
  const [text, setText] = useState("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (disabled || !refocus.current) return;
    refocus.current = false;
    textarea.current?.focus();
  });
  const [gif, setGif] = useState<RetroGif>();
  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!text.trim() || disabled) return;
        if (
          await send({
            type: "add-note",
            column,
            text: text.trim(),
            ...(gif && { gif }),
          })
        ) {
          refocus.current = true;
          setText("");
          setGif(undefined);
          onDraftChange?.(column, false);
        }
      }}
    >
      <Label htmlFor={`new-${column}`} className="sr-only">
        Add a note
      </Label>
      <Textarea
        id={`new-${column}`}
        ref={textarea}
        onKeyDown={submitOnModifierEnter}
        maxLength={1000}
        className="min-h-16 resize-y bg-background"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onDraftChange?.(column, event.target.value.length > 0 || !!gif);
        }}
        placeholder="One thought per note… (⌘/Ctrl + Enter to add)"
        required
        disabled={disabled}
      />
      {gif && (
        <NoteGifDraft
          gif={gif}
          disabled={disabled}
          onRemove={() => {
            setGif(undefined);
            onDraftChange?.(column, !!text);
          }}
        />
      )}
      <div className="flex gap-2">
        <GifPicker
          disabled={disabled}
          onSelect={(selected) => {
            setGif(selected);
            onDraftChange?.(column, true);
          }}
        />
        <Button
          type="submit"
          variant="secondary"
          className="flex-1"
          disabled={disabled || !text.trim()}
        >
          Add to{" "}
          {columns.find((item) => item.id === column)?.title.toLowerCase()}
        </Button>
      </div>
    </form>
  );
}

// Focus only when the editor mounts after an explicit Edit click.
function focusEditor(element: HTMLTextAreaElement | null) {
  element?.focus();
}

function TargetCard({
  notes,
  rank,
  room,
  selfId,
  disabled,
  send,
  remaining,
}: Omit<BoardProps, "onDraftChange"> & {
  notes: RetroNote[];
  rank?: { rank: number; tied: boolean };
  remaining: number;
}) {
  const [representative] = notes;
  const grouped = notes.length > 1;
  const kind = grouped ? "group" : "note";
  const targetId =
    grouped && representative.stackId
      ? representative.stackId
      : representative.id;
  const moderator = room.members.some(
    (member) => member.id === selfId && member.moderator
  );
  const discussed = room.phase === "discuss" || room.phase === "closed";
  const voted = notes.some((note) => note.votedBySelf);
  const votes = notes.reduce((sum, note) => sum + (note.voteCount ?? 0), 0);

  return (
    <article
      id={discussed ? retroSourceAnchor(room, kind, targetId) : undefined}
      tabIndex={discussed ? -1 : undefined}
      className={`scroll-mt-20 space-y-3 rounded-lg border bg-card p-3 text-card-foreground shadow-sm ${voted ? "border-primary ring-1 ring-primary" : ""}`}
    >
      {(grouped || rank) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {rank && (
            <span
              className="font-semibold tabular-nums"
              aria-label={priorityLabel(rank)}
            >
              #{rank.rank}
              {rank.tied && (
                <span className="font-normal text-muted-foreground"> tied</span>
              )}
            </span>
          )}
          {discussed && (
            <Badge variant={votes ? "default" : "secondary"}>
              {votes} {votes === 1 ? "vote" : "votes"}
            </Badge>
          )}
          {grouped && (
            <Badge variant="secondary">{notes.length} grouped notes</Badge>
          )}
          {discussed && (
            <Badge variant="outline" className="ml-auto">
              {
                columns.find((column) => column.id === representative.column)
                  ?.title
              }
            </Badge>
          )}
        </div>
      )}
      <div className="space-y-2">
        {notes.map((note, index) => (
          <Fragment key={note.id}>
            {index > 0 && <NoteSeparator />}
            <div
              id={
                discussed && grouped
                  ? retroSourceAnchor(room, "note", note.id)
                  : undefined
              }
              tabIndex={discussed && grouped ? -1 : undefined}
              className="flex scroll-mt-20 items-start gap-2"
            >
              <NoteContent note={note} selfId={selfId} />
              {moderator && room.phase !== "closed" && (
                <ItemActions
                  kind="note"
                  text={note.text}
                  disabled={disabled}
                  onDelete={() => send({ type: "delete-note", id: note.id })}
                />
              )}
            </div>
          </Fragment>
        ))}
      </div>
      {room.phase === "vote" && (
        <Button
          size="sm"
          className="w-full"
          variant={voted ? "default" : "outline"}
          aria-pressed={voted}
          aria-label={`${voted ? "Remove vote from" : "Vote for"} ${kind}: ${representative.text}`}
          disabled={disabled || (!voted && remaining === 0)}
          onClick={() =>
            void send({ type: "toggle-vote", id: representative.id })
          }
        >
          <ThumbsUp aria-hidden="true" />
          {voted ? "Voted" : "Vote"}
        </Button>
      )}
      {discussed && (
        <NoteComments
          notes={notes}
          room={room}
          selfId={selfId}
          disabled={disabled}
          send={send}
        >
          {moderator && room.phase === "discuss" && (
            <LinkedActionEditor
              room={room}
              kind={kind}
              id={targetId}
              disabled={disabled}
              send={send}
            />
          )}
        </NoteComments>
      )}
    </article>
  );
}

function NoteContent({
  note,
  selfId,
}: {
  note: RetroNote;
  selfId: string | null;
}) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
        {note.text}
      </p>
      {note.gif && <NoteGif key={note.gif.url} gif={note.gif} />}
      <p className="break-words text-xs text-muted-foreground">
        {note.authorName}
        {note.authorId === selfId ? " (you)" : ""}
      </p>
    </div>
  );
}

function NoteCard({
  note,
  selfId,
  disabled,
  send,
}: Pick<BoardProps, "selfId" | "disabled" | "send"> & { note: RetroNote }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);
  const [gif, setGif] = useState(note.gif);
  return (
    <article className="rounded-lg border bg-card p-3 text-card-foreground shadow-sm">
      {editing ? (
        <form
          className="space-y-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (disabled || !text.trim()) return;
            if (
              await send({
                type: "edit-note",
                id: note.id,
                text: text.trim(),
                gif: gif ?? null,
              })
            )
              setEditing(false);
          }}
        >
          <Label htmlFor={`edit-${note.id}`}>Edit your note</Label>
          <Textarea
            id={`edit-${note.id}`}
            onKeyDown={submitOnModifierEnter}
            maxLength={1000}
            className="min-h-24 resize-y"
            value={text}
            onChange={(event) => setText(event.target.value)}
            required
            disabled={disabled}
            ref={focusEditor}
          />
          {gif && (
            <NoteGifDraft
              gif={gif}
              disabled={disabled}
              onRemove={() => setGif(undefined)}
            />
          )}
          <div className="flex items-center gap-2">
            <GifPicker disabled={disabled} onSelect={setGif} />
            <Button size="sm" type="submit" disabled={disabled || !text.trim()}>
              Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex items-start gap-2">
          <NoteContent note={note} selfId={selfId} />
          {note.authorId === selfId && (
            <ItemActions
              kind="note"
              text={note.text}
              disabled={disabled}
              onEdit={() => {
                setText(note.text);
                setGif(note.gif);
                setEditing(true);
              }}
              onDelete={() => send({ type: "delete-note", id: note.id })}
            />
          )}
        </div>
      )}
    </article>
  );
}
