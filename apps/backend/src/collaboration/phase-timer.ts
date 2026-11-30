import type { PhaseTimerCommand, PhaseTimerView } from 'shared/phase-timer';

export type PhaseTimer = {
  durationMs: number;
  remainingMs: number;
  endsAt: number | null;
};

export function viewPhaseTimer(
  timer: PhaseTimer | null | undefined,
  now: number,
): PhaseTimerView | null {
  if (!timer) return null;
  if (timer.endsAt === null)
    return { remainingMs: timer.remainingMs, running: false };
  const remainingMs = Math.max(
    0,
    Math.min(timer.durationMs, timer.endsAt - now),
  );
  return { remainingMs, running: remainingMs > 0 };
}

export function updatePhaseTimer(
  timer: PhaseTimer | null | undefined,
  command: PhaseTimerCommand,
  now: number,
): PhaseTimer | null {
  if (command.action === 'clear') return null;
  if (command.action === 'start') {
    const durationMs = command.seconds * 1000;
    return { durationMs, remainingMs: durationMs, endsAt: now + durationMs };
  }
  if (!timer) return null;
  const current = viewPhaseTimer(timer, now)!;
  switch (command.action) {
    case 'pause':
      return { ...timer, remainingMs: current.remainingMs, endsAt: null };
    case 'resume':
      return !current.running && current.remainingMs > 0
        ? { ...timer, endsAt: now + current.remainingMs }
        : timer;
    case 'reset':
      return {
        ...timer,
        remainingMs: timer.durationMs,
        endsAt: current.running ? now + timer.durationMs : null,
      };
  }
}
