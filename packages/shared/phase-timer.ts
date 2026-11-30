import { z } from "zod";

export const MAX_PHASE_TIMER_SECONDS = 60 * 60;

export const phaseTimerCommandSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("start"),
      seconds: z.number().int().min(1).max(MAX_PHASE_TIMER_SECONDS),
    })
    .strict(),
  z.object({ action: z.literal("pause") }).strict(),
  z.object({ action: z.literal("resume") }).strict(),
  z.object({ action: z.literal("reset") }).strict(),
  z.object({ action: z.literal("clear") }).strict(),
]);

export const phaseTimerViewSchema = z
  .object({
    remainingMs: z
      .number()
      .int()
      .min(0)
      .max(MAX_PHASE_TIMER_SECONDS * 1000),
    running: z.boolean(),
  })
  .strict();

export type PhaseTimerCommand = z.infer<typeof phaseTimerCommandSchema>;
export type PhaseTimerView = z.infer<typeof phaseTimerViewSchema>;
