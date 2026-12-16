import { useId, useRef, useState, type ReactNode } from "react";
import {
  RETRO_MAX_COMMENT_LENGTH,
  RETRO_MAX_NOTE_COMMENTS,
  type RetroComment,
  type RetroNote,
  type RetroRoom,
} from "shared/retrospective";
import { Button } from "ui/components/button";
import { Label } from "ui/components/label";
import { Textarea } from "ui/components/textarea";
import type { RetroSession } from "../../../hooks/use-retro-socket";
import { retroSourceAnchor } from "../../../lib/retro-action-source";
import { submitOnModifierEnter } from "../../../lib/submit-shortcut";
import { ItemActions } from "./item-actions";

type DiscussionProps = {
  room: RetroRoom;
  selfId: string | null;
  disabled: boolean;
  send: RetroSession["send"];
};

export function NoteComments({
  notes,
  room,
  selfId,
  disabled,
  send,
  children,
}: DiscussionProps & { notes: RetroNote[]; children?: ReactNode }) {
  const [composing, setComposing] = useState(false);
  const composerButton = useRef<HTMLButtonElement>(null);
  const editorId = useId();
  const closeComposer = () => {
    setComposing(false);
    requestAnimationFrame(() => composerButton.current?.focus());
  };
  const [representative] = notes;
  const comments = notes.flatMap((note) =>
    (note.comments ?? []).map((comment) => ({ noteId: note.id, comment }))
  );
  const full =
    (representative.comments?.length ?? 0) >= RETRO_MAX_NOTE_COMMENTS;
  const editable = room.phase === "discuss" && !!selfId;
  const moderator = room.members.some(
    (member) => member.id === selfId && member.moderator
  );
  if (!editable && !comments.length) return null;

  return (
    <section
      aria-label={notes.length > 1 ? "Group comments" : "Note comments"}
      className="space-y-3 border-t pt-3"
    >
      <p
        aria-live="polite"
        className={
          comments.length
            ? "text-xs font-medium text-muted-foreground"
            : "sr-only"
        }
      >
        {comments.length} {comments.length === 1 ? "comment" : "comments"}
      </p>
      {!!comments.length && (
        <ul className="space-y-2">
          {comments.map(({ noteId, comment }) => (
            <CommentRow
              key={comment.id}
              comment={comment}
              noteId={noteId}
              room={room}
              own={editable && comment.authorId === selfId}
              moderator={editable && moderator}
              disabled={disabled}
              send={send}
            />
          ))}
        </ul>
      )}
      {editable && (
        <div className="flex flex-wrap items-start gap-2">
          <Button
            ref={composerButton}
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={composing}
            aria-controls={composing ? editorId : undefined}
            disabled={disabled || full}
            onClick={() => setComposing(!composing)}
          >
            Add comment
          </Button>
          {composing && (
            <CommentEditor
              formId={editorId}
              disabled={disabled}
              onCancel={closeComposer}
              onSave={async (text) => {
                if (
                  await send({
                    type: "add-comment",
                    noteId: representative.id,
                    text,
                  })
                )
                  closeComposer();
              }}
            />
          )}
          {children}
        </div>
      )}
    </section>
  );
}

function CommentRow({
  comment,
  noteId,
  room,
  own,
  moderator,
  disabled,
  send,
}: Omit<DiscussionProps, "selfId"> & {
  comment: RetroComment;
  noteId: string;
  own: boolean;
  moderator: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const promoted = room.actions.some(
    (action) =>
      action.source?.kind === "comment" && action.source.id === comment.id
  );
  return (
    <li
      id={retroSourceAnchor(room, "comment", comment.id)}
      tabIndex={-1}
      className="scroll-mt-24 space-y-1 rounded-md bg-muted/40 p-2"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words text-xs font-medium">
          {comment.authorName}
          {own && " (you)"}
          {comment.edited && " · edited"}
        </p>
        {(own || moderator) && (
          <ItemActions
            kind="comment"
            text={comment.text}
            disabled={disabled || editing}
            onEdit={own ? () => setEditing(true) : undefined}
            onDelete={() =>
              send({ type: "delete-comment", noteId, id: comment.id })
            }
          />
        )}
      </div>
      {editing && own ? (
        <CommentEditor
          initialText={comment.text}
          disabled={disabled}
          onCancel={() => setEditing(false)}
          onSave={async (text) => {
            if (
              await send({ type: "edit-comment", noteId, id: comment.id, text })
            )
              setEditing(false);
          }}
        />
      ) : (
        <p className="whitespace-pre-wrap break-words text-sm">
          {comment.text}
        </p>
      )}
      {promoted ? (
        <p className="text-xs text-muted-foreground">Promoted to action item</p>
      ) : moderator && !editing ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() =>
            void send({ type: "promote-comment", noteId, id: comment.id })
          }
        >
          Promote to action
        </Button>
      ) : null}
    </li>
  );
}

function focusCommentEditor(element: HTMLTextAreaElement | null) {
  element?.focus();
}

function CommentEditor({
  formId,
  initialText,
  disabled,
  onSave,
  onCancel,
}: {
  formId?: string;
  initialText?: string;
  disabled: boolean;
  onSave: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [text, setText] = useState(initialText ?? "");
  return (
    <form
      id={formId}
      className="order-last w-full space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !disabled) void onSave(text.trim());
      }}
    >
      <Label htmlFor={id}>
        {initialText === undefined ? "Comment" : "Edit comment"}
      </Label>
      <Textarea
        id={id}
        onKeyDown={submitOnModifierEnter}
        value={text}
        onChange={(event) => setText(event.target.value)}
        ref={focusCommentEditor}
        maxLength={RETRO_MAX_COMMENT_LENGTH}
        disabled={disabled}
        required
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={disabled || !text.trim()}>
          {initialText === undefined ? "Post comment" : "Save comment"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
