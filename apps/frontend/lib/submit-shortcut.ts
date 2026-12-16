import type { KeyboardEvent } from "react";

export function submitOnModifierEnter(
  event: KeyboardEvent<HTMLTextAreaElement>
) {
  if (
    event.key !== "Enter" ||
    !(event.metaKey || event.ctrlKey) ||
    event.nativeEvent.isComposing
  )
    return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}
