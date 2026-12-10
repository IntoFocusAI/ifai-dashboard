import { ExpertRow } from "@/components/v3/story/ExpertRow";
import { StoryCardLive } from "@/components/v3/story/StoryCardLive";
import { CatalogStrip, PriceMatchFigure, StoryLedger } from "@/components/v3/story/StoryLiveFigures";
import type { AiSearchRead } from "@/lib/ai-search/types";
import { DollarCard } from "@/lib/canvas-sdk/story/StoryParts";
import { brandName, brandSite } from "@/lib/brand-copy";
import { satelliteClusters } from "@/lib/canvas-sdk/satellite-clusters";
import type { CanvasEdge, CanvasNode, CanvasSpec, CanvasStory, PriorityItem } from "@/lib/canvas-sdk/types";
import { activeClientSettings } from "@/lib/client/active-client";
import { activeOfferSplit } from "@/lib/fender-canvas/offer-clarity";
import { isPlanPending } from "@/lib/fender-canvas/plan-settled";
import type { PlanItem } from "@/lib/fender-canvas/roadmap-plan";
import type { CanvasBundle } from "@/lib/fender-canvas/types";
import { brandFamilyWords } from "@/lib/story/brand-words";
import { buildStories } from "@/lib/story/build-stories";

const heroOf = (node: CanvasNode) => node.heroValue?.value?.trim() || null;

/** The map's hero texts: main bubbles, and each main bubble's satellites (shown on its hover). */
export function mapHeroes(nodes: CanvasNode[], edges: CanvasEdge[]): { main: string[]; satellites: Record<string, string[]> } {
  const { groups } = satelliteClusters({ nodes, edges } as CanvasSpec);
  const satelliteIds = new Set(groups.flatMap((group) => group.nodes.map((node) => node.id)));
  const main = nodes.filter((node) => !satelliteIds.has(node.id)).map(heroOf).filter((h): h is string => Boolean(h));
  const satellites = Object.fromEntries(groups.map((group) => [group.parent.id, group.nodes.map(heroOf).filter((h): h is string => Boolean(h))]));
  return { main, satellites };
}

/**
 * ST-01: the Balanced map's story column from the canvas reads (decision 224). The stories are
 * pure (lib/story); the price-match row, the won-back figure and the expert row read on the page.
 */
export function buildCanvasStory({
  bundle,
  ai,
  commandItems,
  plan,
  nodes,
  edges,
}: {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  bundle: CanvasBundle | null;
  ai: AiSearchRead;
  commandItems: PriorityItem[];
  plan: readonly PlanItem[] | null;
}): CanvasStory {
  const settings = activeClientSettings();
  const estimates = bundle?.estimates?.phase === "ready" ? bundle.estimates.estimates : null;
  const stories = buildStories({
    brand: brandName(),
    brandFamily: brandFamilyWords(settings.lead_brand_label),
    site: brandSite(),
    buyBoxLine: settings.seller_type === "brand_led",
    ai,
    offers: bundle ? activeOfferSplit(bundle.m) : "loading",
    listingContent: bundle ? (bundle.listingContent ?? null) : "loading",
    requiredFields: bundle ? (bundle.requiredFields ?? null) : "loading",
    plan: plan && !isPlanPending(plan) ? plan : null,
    planPending: !plan || isPlanPending(plan),
    commandItems,
    estimates,
    estimatesLoading: !bundle || !bundle.estimates || bundle.estimates.phase === "loading",
    heroes: mapHeroes(nodes, edges),
  });
  return {
    stories,
    liveFigure: () => <PriceMatchFigure />,
    card: (story, onOpen) => <StoryCardLive story={story} onOpen={onOpen} />,
    // Catalog Health's strip adds won back once a fix is measured; the other card stories show their P1 total.
    strip: (story, onOpen) =>
      story.id === "retail" ? <CatalogStrip dollar={story.dollar} onOpen={onOpen} /> : story.dollar ? <DollarCard dollar={story.dollar} onOpen={onOpen} /> : null,
    ledger: (onOpen) => <StoryLedger estimates={estimates} pending={stories.summary.dollar} onOpen={onOpen} />,
    expert: (action) => <ExpertRow name={settings.expert_name} photo={settings.expert_photo} action={action} />,
  };
}
