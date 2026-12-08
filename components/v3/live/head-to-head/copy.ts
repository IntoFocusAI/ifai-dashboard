/* FDD C-05: every on-screen string the Head to head tab adds. DRAFT wording for Brian Magazu, who
   owns on-screen copy; the pull request lists each one. Brand voice: no contractions, emojis or
   em dashes. Caveats live in tooltips. */

import type { CategoryLeadStatus } from "@/lib/ai-search/category-on-track";
import type { DataStatus } from "@/lib/canvas-sdk/data-status";
import { MIN_SHARE_ANSWERS } from "@/lib/head-to-head/matchups";

/** The brand book status behind each lead word, as Category Battlecards draws it. */
export const MARK_STATUS: Record<Exclude<CategoryLeadStatus, "not_available">, DataStatus> = {
  on_track: "good",
  tied: "okay",
  behind: "bad",
};

const SHARE_BASE = `Shares are of answers with a clear pick; answers with no clear pick are counted beside them. Shares start at ${MIN_SHARE_ANSWERS} answers; below that the figure shows counts.`;

export const TIPS = {
  matchup: (brand: string, rival: string) => ({
    title: "Head-to-head question",
    desc: `A shopping question that names ${brand} and ${rival}, such as "${brand} vs ${rival}". Read from the client's own questions by rule: the rival is the other brand the question names.`,
  }),
  share: {
    title: "AI recommends",
    desc: (brand: string) =>
      `The brand each answer recommends, from the answer reading. ${brand} counts its own brands. On track, Tied or Behind compares ${brand} with this rival, as Category Battlecards does. ${SHARE_BASE}`,
  },
  noPick: {
    title: "No clear pick",
    desc: "Answers that compare the brands without recommending one. They are not in the share.",
  },
  liveWeb: { title: "Live web", desc: `Assistants that search the web before they answer. ${SHARE_BASE}` },
  memory: { title: "Model memory", desc: `Engines that answer from their training data, with web search off. ${SHARE_BASE}` },
  noBrand: {
    title: "Unbranded Discovery",
    desc: "Shopping answers to questions that name no brand: the same answers Competitor Wins counts, with brand names grouped regardless of capital letters.",
  },
  ownWords: {
    title: "Deciding sentence",
    desc: "The sentence in each answer that decides its pick, copied word for word by the answer reader. Sentences with a price are left out. Open the answer to read it in full with its cited pages.",
  },
  unread: {
    title: "Runs not fully read",
    desc: (n: number) =>
      `${n.toLocaleString("en-US")} answers in this selection are left out: their runs are not fully read yet (runs before 9 Nov, or a run with a reading still missing), so they would count the brand named most instead of the brand the answer recommends.`,
  },
  picker: {
    title: "Rivals",
    desc: `Every brand a head-to-head question names, plus every brand AI recommends in ${MIN_SHARE_ANSWERS} or more answers that name no brand. Nobody types this list.`,
  },
} as const;

export const COPY = {
  pickerLabel: "Rival",
  headToHeadTag: "head to head",
  moreRivals: (n: number) => `More rivals (${n})`,
  questionsTitle: (brand: string, rival: string) => `When shoppers ask AI to choose between ${brand} and ${rival}`,
  enginesTitle: "Who AI recommends, by engine",
  reasonsTitle: "In AI's own words",
  forRival: (rival: string) => `When AI recommends ${rival}`,
  forBrand: (brand: string) => `When AI recommends ${brand}`,
  noReason: "No deciding sentence in this selection.",
  byCount: (n: number) =>
    `No deciding sentence: picked by how often each brand is named (${n.toLocaleString("en-US")} ${n === 1 ? "answer" : "answers"}).`,
  backLabel: (rival: string) => `Head to head (${rival})`,
  openAnswer: "Open the answer",
  noRivals: "No rival is recommended in this selection.",
  noEngineAnswers: "No head-to-head answers for these engines.",
  readingsFailed: "Not available*",
  readingsFailedTip:
    "The answer readings for the head-to-head questions could not be read, so rivals a question names but no answer recommends, and the deciding sentences, are missing. Every figure shown still counts the brand each answer recommends.",
  liveWebGroup: "Live web",
  memoryGroup: "Model memory",
  another: "Another brand",
  noPick: "No clear pick",
  answers: "Answers",
  question: "Question",
  category: "Category",
  engine: "Engine",
  status: "Status",
} as const;
