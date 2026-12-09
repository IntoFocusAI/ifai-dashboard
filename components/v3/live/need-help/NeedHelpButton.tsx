"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { LifeBuoy } from "lucide-react";
import { PendingRing } from "@/components/v3/live/PendingFigure";
import { activeClientKey } from "@/lib/client/active-client";
import { NOTE_MAX, resultText } from "@/lib/need-help/need-help";
import { requestHelp } from "@/lib/need-help/need-help-action";
import "@/components/v3/live/need-help/need-help.css";

type Props = {
  actionId: string;
  actionTitle: string;
  /** The dashboard path that opens this action (no origin; the server adds it). */
  actionPath: string;
  className?: string;
  /** The button's words; "Need help?" by default (the story column's expert row: "Ask {name}"). */
  label?: string;
};

type Phase = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; text: string } | { kind: "failed"; text: string };

/**
 * N-07: "Need help?" on one action. Opens a small form with an optional note and sends the
 * request to the brand's IntoFocus expert through the server. No owner or tier toggles.
 */
export function NeedHelpButton({ actionId, actionTitle, actionPath, className = "cc-undo-btn", label }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const id = useId();

  const open = () => {
    if (phase.kind !== "sent") setPhase({ kind: "idle" });
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPhase({ kind: "sending" });
    const result = await requestHelp({ clientKey: activeClientKey(), actionId, actionTitle, actionPath, note }).catch(() => null);
    const sent = result?.ok === true || (result?.ok === false && result.reason === "too_soon");
    const text = result ? resultText(result) : resultText({ ok: false, reason: "not_delivered" });
    setPhase(sent ? { kind: "sent", text } : { kind: "failed", text });
    if (sent) setNote("");
  }

  return (
    <>
      <button type="button" className={className} onClick={open} data-need-help={actionId} aria-haspopup="dialog">
        {label ? null : <LifeBuoy size={11} aria-hidden="true" />}
        {label ?? "Need help?"}
      </button>
      <dialog ref={dialog} className="need-help-dialog" aria-labelledby={`${id}-head`} data-need-help-dialog={actionId}>
        <form className="set-aside-form" onSubmit={submit} noValidate>
          <div className="set-aside-form-head" id={`${id}-head`}>
            Need help? {actionTitle}
          </div>
          <p className="set-aside-form-hint">
            Your IntoFocus expert gets this action, its dashboard link and your name, and follows up with you.
          </p>
          {phase.kind === "sent" ? (
            <p className="need-help-sent" role="status" data-need-help-sent="">
              {phase.text}
            </p>
          ) : (
            <label className="set-aside-field" htmlFor={`${id}-note`}>
              <span>Note (optional)</span>
              <textarea
                id={`${id}-note`}
                value={note}
                maxLength={NOTE_MAX}
                rows={3}
                placeholder="What would you like help with?"
                onChange={(event) => setNote(event.target.value)}
                data-need-help-note=""
              />
            </label>
          )}
          {phase.kind === "failed" ? (
            <p className="set-aside-error" role="alert" data-need-help-failed="">
              {phase.text}
            </p>
          ) : null}
          <div className="set-aside-actions">
            {phase.kind === "sent" ? null : (
              <button type="submit" className="cc-open-btn" disabled={phase.kind === "sending"} data-need-help-send="">
                {phase.kind === "sending" ? (
                  <span className="need-help-sending">
                    <PendingRing label="Sending" />
                    Sending
                  </span>
                ) : (
                  "Send request"
                )}
              </button>
            )}
            <button type="button" className="cc-undo-btn" onClick={close}>
              {phase.kind === "sent" ? "Close" : "Cancel"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
