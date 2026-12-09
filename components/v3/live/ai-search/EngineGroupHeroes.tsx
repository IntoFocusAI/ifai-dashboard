"use client";

import { HeroCompact } from "@/components/v3/live/HeroBand";
import { StatusMark } from "@/components/v3/live/StatusMark";
import { CitationPieDisc } from "@/components/v3/live/ai-search/CitationPieDisc";
import { CopyTip } from "@/components/v3/live/ai-search/CopyTip";
import { EvidenceLink } from "@/components/v3/live/ai-search/EvidenceLink";
import { setEngineGroupChoice } from "@/components/v3/live/ai-search/engine-group-store";
import { pieTip, ratePie } from "@/components/v3/live/ai-search/EngineComparisonLead";
import { MixedScoringTip } from "@/components/v3/live/ai-search/MixedScoringTip";
import { UnreadMark } from "@/components/v3/live/ai-search/UnreadMark";
import { AI_TABS } from "@/lib/ai-search/canvas-surfaces";
import { ENGINE_GROUP_TIPS, type EngineGroup } from "@/lib/ai-search/engine-group";
import { engineGroupUnbranded } from "@/lib/ai-search/engine-group-tally";
import type { RoleGroupTally } from "@/lib/ai-search/question-role";
import { leadRateTip, roleRateLead, UNBRANDED_RATE_BANDS } from "@/lib/ai-search/summary";

const GROUPS: readonly EngineGroup[] = ["search", "api"];

/**
 * Decision 228: Engine Comparison splits Unbranded Discovery into live web engines (they search the
 * web) and model memory engines (the API lanes, web search off). Each figure follows the Engines
 * switch: a group the switch leaves out, or with no resolved answer, shows no figure. Round 3b
 * (Brian Magazu, 8 Dec 2026): each figure has the same pie as the cards beside it, and its N of M
 * sits in the percentage's tooltip only, whose title names the Unbranded Discovery rate. The
 * percentage opens that group's resolved Unbranded Discovery answers on Run Details: it sets the
 * shared Engines switch to the group, so Run Details shows the same engines.
 */
export function EngineGroupHeroes({ engines, mixed }: { engines: readonly RoleGroupTally[]; mixed: boolean }) {
  const sides = GROUPS.map((group) => ({ group, tally: engineGroupUnbranded(engines, group) })).filter(
    ({ tally }) => tally.resolved > 0,
  );
  if (!sides.length) return null;
  return (
    <div className="ai-engine-group-heroes" data-ai-engine-group-heroes="">
      {sides.map(({ group, tally }) => {
        const tip = ENGINE_GROUP_TIPS[group]!;
        const lead = roleRateLead(tally, UNBRANDED_RATE_BANDS);
        return (
          <HeroCompact
            key={group}
            attrs={{ "data-ai-engine-group-hero": group }}
            heading={
              <CopyTip label={tip.title} description={tip.desc}>
                {tip.title}
              </CopyTip>
            }
            figure={
              <>
                <span
                  className="ai-lead-figure"
                  style={lead.color ? { color: lead.color } : undefined}
                  data-ai-engine-group-rate={group}
                >
                  <EvidenceLink
                    focus={{ field: "role", value: "unbranded_discovery/resolved" }}
                    tab={AI_TABS.simulations}
                    onOpen={() => setEngineGroupChoice(group)}
                  >
                    <MixedScoringTip mixed={mixed} basis={{ label: `${tip.title}: Unbranded Discovery rate`, note: leadRateTip(tally) }}>
                      {lead.rate}
                    </MixedScoringTip>
                  </EvidenceLink>
                  <UnreadMark tally={tally} />
                </span>
                <CitationPieDisc pie={ratePie(`engine-group-${group}`, tip.title, tally)} tip={pieTip(tally)} />
              </>
            }
            details={lead.status ? <StatusMark status={lead.status} /> : null}
          />
        );
      })}
    </div>
  );
}
