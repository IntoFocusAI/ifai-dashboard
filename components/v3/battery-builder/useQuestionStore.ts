"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { loadQuestions, questionCategories, type EditablePrompt } from "@/lib/ai-search/prompt-editor";
import type { BrandWords } from "@/lib/battery-builder/suggest-type";
import { activeClient } from "@/lib/client/active-client";

/**
 * The signed-in staff member's view of the active client's questions, for the Builder. The same
 * read for every client (A-08); the client is only the key passed to the store.
 */
export function useQuestionStore() {
  const client = activeClient();
  const [existing, setExisting] = useState<EditablePrompt[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setExisting(await loadQuestions(client.key));
  }, [client.key]);

  useEffect(() => {
    let cancelled = false;
    loadQuestions(client.key)
      .then((rows) => {
        if (!cancelled) setExisting(rows);
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client.key]);

  /** Categories of the shopping questions (fact-check-only categories are left out of the presets). */
  const categories = useMemo(() => questionCategories(existing.filter((p) => p.prompt_kind !== "probe")), [existing]);
  const activeCount = useMemo(() => existing.filter((p) => p.active).length, [existing]);
  const words: BrandWords = useMemo(
    () => ({
      brands: [...client.settings.brand_name_terms, ...client.settings.portfolio_brands],
      productLines: client.settings.product_line_terms,
    }),
    [client.settings],
  );

  return { client, existing, loaded, loadError, setLoadError, refresh, categories, activeCount, words };
}
