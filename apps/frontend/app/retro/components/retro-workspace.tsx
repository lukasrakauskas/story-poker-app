"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { RetroColumn, RetroPhase } from "shared/retrospective";
import { Button } from "ui/components/button";
import { useRetro } from "./retro-provider";
import { RetroLobby } from "./retro-lobby";
import { NoteBoard } from "./note-board";
import { NoteGrouping } from "./note-grouping";
import { ActionItems } from "./action-items";
import { MobileActions, useCompactDiscussion } from "./mobile-actions";
import { RoomDetails } from "./room-details";
import { PhaseAdvanceDialog } from "./phase-advance-dialog";
import { RetroExport } from "./retro-export";
import { RetroStatus } from "./retro-status";
import { RetroHistoryChoice } from "./retro-history-choice";
import { PhaseTimerControl } from "../../../components/phase-timer";

const phases: {
  id: RetroPhase;
  label: string;
  description: string;
  next?: string;
}[] = [
  {
    id: "write",
    label: "Write",
    description:
      "Only you can see your notes until the moderator reveals the board.",
    next: "Reveal and arrange notes",
  },
  {
    id: "group",
    label: "Arrange",
    description:
      "Drag a note onto another note to group them. Each group gets one vote and one comment thread.",
    next: "Start voting",
  },
  {
    id: "vote",
    label: "Vote",
    description:
      "Vote for up to three notes or groups. Totals stay hidden until discussion.",
    next: "Start discussion",
  },
  {
    id: "discuss",
    label: "Discuss",
    description: "Start with the most-voted topics and agree on next steps.",
    next: "Close retrospective",
  },
  {
    id: "closed",
    label: "Closed",
    description: "Export the result to share it with the team.",
  },
];

export function RetroWorkspace({ initialCode }: { initialCode?: string }) {
  const {
    room,
    selfId,
    connection,
    pending,
    error,
    retry,
    reconnectAttempt,
    recovery,
    terminal: sessionTerminal,
    send,
    sendPresence,
    presence,
    forgetRememberedSession,
    historySaved,
    historyPreference,
    historyPreferenceSaved,
    historyDisabled,
    chooseHistoryPreference,
  } = useRetro();
  const compactDiscussion = useCompactDiscussion();
  const [now, setNow] = useState<number | null>(null);
  const [draftColumns, setDraftColumns] = useState<RetroColumn[]>([]);
  useEffect(() => {
    // Synchronize the browser clock after hydration, then keep the expiry boundary current.
    // oxlint-disable-next-line react/set-state-in-effect
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const expired =
    error?.code === "room-expired" ||
    !!(room && now !== null && now >= room.expiresAt);
  const removed = error?.code === "removed";
  const invalid = error?.code === "invalid-session" || removed;
  const terminal =
    sessionTerminal || expired || invalid || room?.phase === "closed";
  const disabled =
    connection !== "connected" ||
    pending ||
    expired ||
    invalid ||
    room?.phase === "closed" ||
    !selfId;
  const self = room?.members.find((member) => member.id === selfId);
  const moderator = !!self?.moderator;
  const current = phases.find((phase) => phase.id === room?.phase);
  const readinessPhase = room?.phase === "write" || room?.phase === "vote";
  const activeMembers = readinessPhase
    ? (room?.members ?? []).filter((member) => member.connected)
    : [];
  const readyMembers = activeMembers.filter((member) => member.ready);
  const votedMembers = activeMembers.filter((member) => member.voted);
  const notReadyNames = activeMembers
    .filter((member) => !member.ready)
    .map((member) => member.name);
  const remaining = room
    ? Math.max(0, 3 - room.notes.filter((note) => note.votedBySelf).length)
    : 3;
  const minutes =
    room && now !== null
      ? Math.max(0, Math.ceil((room.expiresAt - now) / 60000))
      : null;
  const supportingError =
    error && ["configuration", "connection", "timeout"].includes(error.code)
      ? error
      : null;
  const actionError =
    error && !supportingError && !invalid && !expired ? error : null;
  const historyChoiceRequired =
    !!room &&
    (historyPreference === null ||
      (historyDisabled && historyPreference.mode !== "none"));

  return (
    <main
      className={`mx-auto flex max-w-[1800px] flex-col gap-4 px-4 py-4 sm:px-6 ${room ? "xl:h-full xl:min-h-[36rem]" : ""}`}
    >
      <nav
        className="flex shrink-0 flex-wrap gap-4 text-sm"
        aria-label="Retrospective navigation"
      >
        <Link className="underline underline-offset-4" href="/retro">
          Start or join a room
        </Link>
        <Link className="underline underline-offset-4" href="/retro/history">
          Previous retrospectives
        </Link>
      </nav>
      {room && (invalid || expired) && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-destructive/50 bg-destructive/5 p-4 text-sm"
        >
          <p className="font-medium">
            {error?.message ??
              "This room has expired. The last snapshot is read-only."}
          </p>
          {invalid && (
            <p>
              {removed
                ? "Your former session and reconnect credential are no longer valid. Its existing notes keep their author attribution, but this browser cannot mutate them."
                : "This connection no longer owns the session. The last snapshot is read-only. If you reopened the room in another tab, use that tab or reopen it here. If the saved credential was rejected, join with a new name; the old notes and moderator role cannot be reclaimed."}
            </p>
          )}
          <a
            className="inline-block underline underline-offset-4"
            href={
              invalid && !removed
                ? `/retro/${encodeURIComponent(room.code)}`
                : "/retro"
            }
          >
            {invalid && !removed ? "Reopen room" : "Start or join another room"}
          </a>
        </div>
      )}
      {room && actionError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 text-sm font-medium"
        >
          {actionError.message}
        </p>
      )}
      {!room ? (
        <RetroLobby initialCode={initialCode} />
      ) : (
        <>
          <header className="shrink-0 space-y-3 rounded-lg border bg-card p-3">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
              <h1 className="min-w-0 break-words text-xl font-semibold tracking-tight">
                {room.title}
              </h1>
              <RetroStatus
                connection={connection}
                pending={pending}
                error={supportingError}
                retry={retry}
                historySaved={historySaved}
                historyPreferenceSaved={historyPreferenceSaved}
                historyDisabled={historyDisabled}
                expired={expired}
                reconnectAttempt={reconnectAttempt}
                recovery={recovery}
                terminal={terminal}
                minutes={minutes}
                phase={room.phase}
              />
            </div>
            <ol
              aria-label="Retrospective phases"
              className="grid grid-cols-5 gap-1"
            >
              {phases.map((phase, index) => (
                <li
                  key={phase.id}
                  aria-current={room.phase === phase.id ? "step" : undefined}
                  className={`rounded-md px-1 py-1 text-center text-xs sm:text-sm ${room.phase === phase.id ? "bg-primary font-medium text-primary-foreground" : "bg-muted/50 text-muted-foreground"}`}
                >
                  <span className="hidden sm:inline">{index + 1}. </span>
                  {phase.label}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="min-w-0 space-y-1 text-sm">
                <h2
                  className={
                    room.phase === "closed" ? "font-semibold" : "sr-only"
                  }
                >
                  {room.phase === "closed"
                    ? "Retrospective complete · read-only"
                    : current?.label}
                </h2>
                <p className="text-muted-foreground">{current?.description}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 font-medium empty:hidden">
                  {room.phase === "write" &&
                    room.submittedNoteCount !== undefined && (
                      <output>
                        {room.submittedNoteCount}{" "}
                        {room.submittedNoteCount === 1 ? "note" : "notes"}{" "}
                        submitted across the room
                      </output>
                    )}
                  {room.phase === "vote" && (
                    <output>{remaining} of 3 votes remaining</output>
                  )}
                  {readinessPhase && (
                    <output>
                      {readyMembers.length} of {activeMembers.length} active
                      participants ready
                      {room.phase === "vote" &&
                        ` · ${votedMembers.length} of ${activeMembers.length} voted`}
                    </output>
                  )}
                </div>
                {room.phase === "write" &&
                  !self?.ready &&
                  draftColumns.length > 0 && (
                    <p className="text-xs font-medium text-destructive">
                      Submit or clear your note drafts before marking writing
                      done.
                    </p>
                  )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {room.phase !== "closed" && (
                  <PhaseTimerControl
                    compact
                    timer={room.phaseTimer}
                    moderator={moderator}
                    disabled={disabled}
                    send={(timer) => void send({ type: "phase-timer", timer })}
                  />
                )}
                {readinessPhase && self && (
                  <Button
                    variant={self.ready ? "secondary" : "outline"}
                    disabled={
                      disabled ||
                      (room.phase === "write" &&
                        !self.ready &&
                        draftColumns.length > 0)
                    }
                    onClick={() => void send({ type: "toggle-ready" })}
                  >
                    {self.ready
                      ? "Mark as not ready"
                      : room.phase === "write"
                        ? "Mark writing done"
                        : "Mark voting done"}
                  </Button>
                )}
                {moderator && current?.next && room.phase !== "closed" && (
                  <PhaseAdvanceDialog
                    phase={room.phase}
                    label={current.next}
                    disabled={disabled}
                    notReadyNames={notReadyNames}
                    hasUnsentDraft={draftColumns.length > 0}
                    onConfirm={async () => {
                      const success = await send({ type: "advance" });
                      if (success) setDraftColumns([]);
                      return success;
                    }}
                  />
                )}
              </div>
            </div>
          </header>
          <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[minmax(0,1fr)]">
            <div
              key={room.phase}
              className="min-w-0 space-y-4 xl:overflow-y-auto xl:overscroll-contain xl:p-1"
            >
              {historyChoiceRequired && (
                <RetroHistoryChoice
                  key={`${room.code}:${room.expiresAt}:${historyPreference?.mode ?? "new"}`}
                  previous={historyPreference}
                  onChoose={chooseHistoryPreference}
                />
              )}
              {room.phase === "discuss" && compactDiscussion && (
                <MobileActions
                  room={room}
                  moderator={moderator}
                  disabled={disabled}
                  send={send}
                />
              )}
              {room.phase === "group" ? (
                <NoteGrouping
                  room={room}
                  moderator={moderator}
                  disabled={disabled}
                  send={send}
                  sendPresence={sendPresence}
                  presence={presence}
                />
              ) : (
                <NoteBoard
                  room={room}
                  selfId={selfId}
                  disabled={disabled}
                  send={send}
                  onDraftChange={(column, hasDraft) =>
                    setDraftColumns((currentDrafts) =>
                      hasDraft
                        ? currentDrafts.includes(column)
                          ? currentDrafts
                          : [...currentDrafts, column]
                        : currentDrafts.filter((item) => item !== column)
                    )
                  }
                />
              )}
              {room.phase === "closed" && (
                <RetroExport room={room} selfId={selfId} />
              )}
            </div>
            <aside
              aria-label="Room information and actions"
              className="space-y-4 xl:overflow-y-auto xl:overscroll-contain xl:p-1"
            >
              {((room.phase === "discuss" && !compactDiscussion) ||
                room.phase === "closed") && (
                <ActionItems
                  room={room}
                  moderator={moderator}
                  disabled={disabled}
                  send={send}
                />
              )}
              <RoomDetails
                room={room}
                selfId={selfId}
                disabled={disabled}
                send={send}
                onForget={
                  expired
                    ? undefined
                    : () => void forgetRememberedSession(room.code)
                }
                forgetDisabled={pending}
              />
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
