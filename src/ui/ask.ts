import { escape } from "./panel.ts";
import { TEXT } from "../text/ui.ts";

/** A question before something that can't be undone. */
export type Question = {
  title: string;
  text: string;
  /** What the confirming button does, as a verb. */
  confirm: string;
  /** Something is lost for good: the button is red. */
  danger?: boolean;
};

/**
 * Asks in the game's own dialog, never the browser's. Resolves true only when
 * the player confirms; Cancel, Esc and a tap outside all mean no. While it's
 * open the rest of the game takes no taps or keys.
 */
export function ask(question: Question): Promise<boolean> {
  const dialog = document.createElement("dialog");
  dialog.className = "ask";
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-labelledby", "ask-title");
  dialog.setAttribute("aria-describedby", "ask-text");
  dialog.innerHTML = `<div class="ask-body">
      <h2 id="ask-title">${escape(question.title)}</h2>
      <p id="ask-text">${escape(question.text)}</p>
      <div class="ask-actions">
        <button type="button" class="ask-cancel" data-answer="no" autofocus>${escape(TEXT.cancel)}</button>
        <button type="button" class="ask-confirm${question.danger ? " is-danger" : ""}" data-answer="yes">${escape(question.confirm)}</button>
      </div></div>`;
  return new Promise((resolve) => {
    dialog.addEventListener("click", (event) => {
      const answer = (event.target as HTMLElement).closest<HTMLElement>("[data-answer]")?.dataset
        .answer;
      if (answer) dialog.close(answer);
      // The body fills the dialog, so a tap on the dialog itself is on the dimmed outside.
      else if (event.target === dialog) dialog.close("no");
    });
    // The game's own keys (Esc closes a sheet, for one) stay out of it.
    dialog.addEventListener("keydown", (event) => event.stopPropagation());
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
