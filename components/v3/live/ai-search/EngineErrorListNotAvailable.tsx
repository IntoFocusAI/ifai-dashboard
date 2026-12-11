"use client";

import { ENGINE_ERROR_LIST_FAILED } from "@/lib/ai-search/engine-errors";

export const ENGINE_ERROR_LIST_TITLE = "Not available";

/**
 * Not available* in place of a figure that leaves out engine errors, when the engine-error list
 * did not load. A figure drawn without the list would count engine errors as answers.
 */
export function EngineErrorListNotAvailable() {
  return (
    <span
      className="ifai-term"
      data-engine-error-list-failed
      data-ifai-tooltip-title={ENGINE_ERROR_LIST_TITLE}
      data-ifai-tooltip-desc={ENGINE_ERROR_LIST_FAILED}
      tabIndex={0}
      aria-label={`${ENGINE_ERROR_LIST_TITLE}: ${ENGINE_ERROR_LIST_FAILED}`}
    >
      Not available*
    </span>
  );
}
