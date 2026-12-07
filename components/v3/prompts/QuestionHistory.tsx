"use client";

import { useEffect, useState } from "react";
import { LoadingMark } from "@/components/v3/live/LoadingMark";
import type { ClientKey } from "@/lib/client/active-client";
import { formatCheckedAt } from "@/lib/fender-canvas/featured-offer-copy";
import { loadQuestionVersions, versionChanges, versionTitle, type QuestionVersion } from "@/lib/prompts/question-history";

/** Every version of one question, newest first, each compared with the one before it. Staff only. */
export function QuestionHistory({ client, promptKey, refresh }: { client: ClientKey; promptKey: string; refresh: number }) {
  const [versions, setVersions] = useState<QuestionVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadQuestionVersions(client, promptKey)
      .then((rows) => {
        if (live) {
          setVersions(rows);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      live = false;
    };
  }, [client, promptKey, refresh]);

  if (error) return <p className="pe-history-empty">{error}</p>;
  if (!versions) return <LoadingMark label="Loading history" />;
  if (!versions.length) return <p className="pe-history-empty">No changes recorded.</p>;

  return (
    <ol className="pe-history" data-question-history={promptKey}>
      {versions.map((v, i) => {
        const changes = versionChanges(v, versions[i + 1]);
        const who = v.edited_by_name ? ` by ${v.edited_by_name}` : "";
        return (
          <li key={v.version_no}>
            <p className="pe-history-title">
              {versionTitle(v)}
              <span className="pe-history-when">
                {" "}
                · {formatCheckedAt(v.edited_at) ?? v.edited_at}
                {who}
              </span>
            </p>
            {changes.map((c) => (
              <dl key={c.field} className="pe-history-change">
                <dt>{c.field}</dt>
                <dd>
                  <span className="pe-history-before">{c.before}</span>
                  <span aria-hidden> → </span>
                  <span className="pe-history-after">{c.after}</span>
                </dd>
              </dl>
            ))}
          </li>
        );
      })}
    </ol>
  );
}
