"use client";

import { useEffect, useRef, useState } from "react";
import type { RetroRoom } from "shared/retrospective";
import type { RetroSession } from "../../../hooks/use-retro-socket";
import { Button } from "ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "ui/components/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "ui/components/alert-dialog";
import { Input } from "ui/components/input";
import { Label } from "ui/components/label";

export function RoomDetails({
  room,
  selfId,
  disabled,
  send,
  onForget,
  forgetDisabled,
}: {
  room: RetroRoom;
  selfId: string | null;
  disabled: boolean;
  send: RetroSession["send"];
  onForget?: () => void;
  forgetDisabled: boolean;
}) {
  const [origin, setOrigin] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const mounted = useRef(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const link = `${origin}/retro/${encodeURIComponent(room.code)}`;
  const self = room.members.find((member) => member.id === selfId);
  const moderatorOnline = room.members.some(
    (member) => member.moderator && member.connected
  );

  useEffect(() => {
    mounted.current = true;
    // Synchronize a browser-only origin after hydration (SSR must use the same initial value).
    // oxlint-disable-next-line react/set-state-in-effect
    setOrigin(window.location.origin);
    return () => {
      mounted.current = false;
      clearTimeout(copyTimer.current);
    };
  }, []);

  async function copyLink() {
    clearTimeout(copyTimer.current);
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(link);
      if (!mounted.current) return;
      setCopyStatus("Link copied.");
      copyTimer.current = setTimeout(() => setCopyStatus(""), 3000);
    } catch {
      if (mounted.current)
        setCopyStatus(
          "Could not copy. Select the link above and copy it manually."
        );
    }
  }

  return (
    <Card className="gap-4 py-4">
      <CardHeader className="px-4">
        <CardTitle>
          {room.phase === "closed"
            ? "Final participant record"
            : "Invite your team"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-4">
        {room.phase !== "closed" && (
          <div className="space-y-2">
            <Label htmlFor="retro-invite" className="sr-only">
              Room link
            </Label>
            <div className="flex gap-2">
              <Input
                id="retro-invite"
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
              />
              <Button
                variant="secondary"
                onClick={() => void copyLink()}
                disabled={!origin}
              >
                Copy
              </Button>
            </div>
            <output className="block text-xs text-muted-foreground empty:hidden">
              {copyStatus}
            </output>
          </div>
        )}
        {room.phase !== "closed" && !moderatorOnline && (
          <div className="space-y-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3">
            <p className="text-sm">No moderator is online.</p>
            {self?.connected && (
              <Button
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() => void send({ type: "claim-moderator" })}
              >
                Claim moderator role
              </Button>
            )}
          </div>
        )}
        <div className="space-y-3 border-t pt-4">
          <h2 className="text-sm font-semibold">
            {room.phase === "closed"
              ? `Participants at closure · ${room.members.length}`
              : `People · ${room.members.filter((member) => member.connected).length} online / ${room.members.length}`}
          </h2>
          <ul aria-label="Retrospective participants" className="space-y-3">
            {room.members.map((member) => (
              <li key={member.id} className="space-y-1 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-medium">
                      {member.name}
                      {member.id === selfId && " (you)"}
                    </p>
                    {member.moderator && (
                      <p className="text-xs text-muted-foreground">Moderator</p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {room.phase === "closed"
                      ? member.connected
                        ? "Present at closure"
                        : "Offline at closure"
                      : !member.connected
                        ? "Offline"
                        : room.phase === "write" || room.phase === "vote"
                          ? member.ready
                            ? "Ready"
                            : "Not ready"
                          : "Online"}
                    {room.phase === "vote" &&
                      member.connected &&
                      (member.voted ? " · Voted" : " · No votes cast")}
                  </span>
                </div>
                {self?.moderator &&
                  member.id !== self.id &&
                  room.phase !== "closed" && (
                    <div className="-ml-2.5 flex flex-wrap gap-1">
                      {member.connected && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={disabled}
                          aria-label={`Transfer moderator to ${member.name}`}
                          onClick={() =>
                            void send({
                              type: "transfer-moderator",
                              memberId: member.id,
                            })
                          }
                        >
                          Make moderator
                        </Button>
                      )}
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={disabled}
                            className="text-destructive"
                            aria-label={`Remove participant ${member.name}`}
                          >
                            Remove
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              Remove {member.name}?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              Their session will be revoked and their active
                              connection will close. Existing notes keep the
                              author name, but their votes will be removed.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              variant="destructive"
                              disabled={disabled}
                              onClick={() =>
                                void send({
                                  type: "remove-member",
                                  memberId: member.id,
                                })
                              }
                            >
                              Remove participant
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  )}
              </li>
            ))}
          </ul>
        </div>
        {onForget && (
          <Button
            className="w-full text-muted-foreground"
            size="sm"
            variant="ghost"
            disabled={forgetDisabled}
            onClick={onForget}
          >
            Forget this browser session
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
