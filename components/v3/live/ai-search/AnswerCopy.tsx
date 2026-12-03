import { PendingRing } from "@/components/v3/live/PendingFigure";
import { answerCopy, type AnswerRead } from "@/components/v3/live/ai-search/useAnswerText";

/**
 * The stored answer's text, or the state of its read. While the read is loading the sentence
 * ("Loading the stored answer.") always sits beside the loading ring (Worker 34.13).
 * `ready` replaces the stored text for a settled read (Why not the brand shows its own summary).
 */
export function AnswerCopy({ answer, empty, ready }: { answer: AnswerRead; empty: string; ready?: string | null }) {
  if (answer.status === "loading") {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <PendingRing label="Loading the stored answer" />
        {answerCopy(answer, empty)}
      </span>
    );
  }
  if (answer.status === "ready" && ready) return <>{ready}</>;
  return <>{answerCopy(answer, empty)}</>;
}
