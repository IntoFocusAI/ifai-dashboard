"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CheckSetAsides } from "@/components/v3/live/SetAsideTable";
import { DoneForm, SetAsideForm } from "@/lib/set-aside/SetAsideForm";

/* The Done / Set aside form for one check row (R-15 fix list, Brian Magazu, 30 Nov 2026).

   The form used to open in a row inside the table's scroll box: cramped to one cell's width on a
   wide screen, below the fold, with a second scrollbar. Now the row only marks where the form
   belongs; the form opens just under the table's scroll box, across the table's full width, and
   scrolls into view. Every set-aside table gets this through the same call. A table without a
   scroll box falls back to the old in-table row. */

export function SetAsideFormRow({
  ctl,
  entityKey,
  entityLabel,
  colSpan,
}: {
  ctl: CheckSetAsides;
  entityKey: string;
  entityLabel?: string | null;
  colSpan: number;
}) {
  const open = ctl.formFor?.key === entityKey && !ctl.active.has(entityKey);
  const anchorRef = useRef<HTMLTableRowElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [inline, setInline] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const scroller = anchorRef.current?.closest<HTMLElement>("[data-table-id]");
    if (!scroller) {
      setInline(true);
      return () => setInline(false);
    }
    const el = document.createElement("div");
    el.className = "set-aside-form-host";
    el.dataset.setAsideFormHost = entityKey;
    scroller.insertAdjacentElement("afterend", el);
    setHost(el);
    return () => {
      el.remove();
      setHost(null);
    };
  }, [open, entityKey]);

  useEffect(() => {
    host?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [host]);

  if (!open || !ctl.formFor) return null;
  const subject = `${entityLabel || entityKey} on ${ctl.checkName}`;
  const form =
    ctl.formFor.mode === "done" ? (
      <DoneForm
        subject={subject}
        onCancel={ctl.closeForm}
        onSubmit={async (input) => {
          const result = await ctl.markDone({ ...input, entityKey, entityLabel: entityLabel ?? null });
          if (result.ok) ctl.closeForm();
          return result;
        }}
      />
    ) : (
      <SetAsideForm
        checkKey={ctl.checkKey}
        subject={subject}
        onCancel={ctl.closeForm}
        onSubmit={async (input) => {
          const result = await ctl.setAside({ ...input, entityKey, entityLabel: entityLabel ?? null });
          if (result.ok) ctl.closeForm();
          return result;
        }}
      />
    );

  if (inline) {
    return (
      <tr className="set-aside-form-row">
        <td colSpan={colSpan}>{form}</td>
      </tr>
    );
  }
  return (
    <tr ref={anchorRef} className="set-aside-form-anchor" hidden aria-hidden="true">
      {host ? createPortal(form, host) : null}
    </tr>
  );
}
