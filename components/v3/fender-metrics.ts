import type { CanvasMetric } from "@/lib/canvas-sdk";
import { brandName, brandSite } from "@/lib/brand-copy";
import { enterprisePotentialEstimate, phaseOneLiftEstimate } from "@/lib/fender-canvas/analyst-estimates";

/**
 * Canonical names and display values for the compact dashboard signals.
 * Widget category names are intentionally not copied here: the UI resolves
 * them from `spokeData`, so renaming a hub/spoke updates the picker too.
 */
export const FENDER_METRICS = {
  activeOfferCoverage: {
    id: "active-offer-coverage",
    spokeId: "hub",
    label: "Active Amazon Offer Coverage",
    value: "See read",
    detail: "Active offers load with the catalog read",
    tone: "warning",
    subTab: "Briefing",
    provenance: "live",
  },
  buyBoxRetention: {
    id: "buy-box-retention",
    spokeId: "ecommerce",
    label: "Confirmed Amazon 1P Buy Box",
    value: "See read",
    detail: "Amazon 1P share of active offers",
    tone: "danger",
    subTab: "Retail Overview",
    provenance: "live",
  },
  sellerDataCoverage: {
    id: "seller-data-coverage",
    spokeId: "ecommerce",
    label: "Seller Data Harvested",
    value: "See read",
    detail: "Seller rows in the catalog read",
    tone: "warning",
    subTab: "Retail Overview",
    provenance: "live",
  },
  flaggedAsins: {
    id: "flagged-asins",
    spokeId: "ecommerce",
    label: "MAP violations",
    value: "Unavailable",
    detail: "The MAP listing read did not succeed.",
    tone: "warning",
    subTab: "MAP Leakage",
    provenance: "live",
  },
  suppressedListings: {
    id: "suppressed-listings",
    spokeId: "ecommerce",
    label: "Suppressed Listings",
    value: "Loading",
    detail: "The Suppressed Listings read is still loading.",
    tone: "warning",
    subTab: "Suppressed Listings",
    provenance: "live",
  },
  strandedReviews: {
    id: "stranded-reviews",
    spokeId: "ecommerce",
    label: "Stranded Customer Reviews",
    value: "See read",
    detail: "Split across partner bundle pages",
    tone: "danger",
    subTab: "Catalog Governance",
    provenance: "live",
  },
  amazonMapDrift: {
    id: "amazon-map-drift",
    spokeId: "ecommerce",
    label: "Average Amazon Price Drift",
    value: "Unavailable",
    detail: "The live MAP read is not available.",
    tone: "danger",
    subTab: "MAP Leakage",
    provenance: "live",
  },
  overallAiWinRate: {
    id: "overall-ai-win-rate",
    spokeId: "aeo",
    label: "Unbranded Discovery",
    value: "Loading",
    detail: "Branded Consideration loads with the published run",
    tone: "neutral",
    subTab: "Run Summary",
    provenance: "live",
  },
  resolvedSimulations: {
    id: "resolved-simulations",
    spokeId: "aeo",
    label: "Answered AI Calls",
    value: "Loading",
    detail: "Reading the published AI run",
    tone: "neutral",
    subTab: "Run Summary",
    provenance: "live",
  },
  confirmedHallucinations: {
    id: "confirmed-hallucinations",
    spokeId: "aeo",
    label: "Product Fact Checks",
    value: "Loading",
    detail: "Reading the published AI run",
    tone: "neutral",
    subTab: "Product Fact Checks",
    provenance: "live",
  },
  fenderFindability: {
    id: "fender-findability",
    spokeId: "specs",
    label: "Exact official product pages",
    value: "Unavailable",
    detail: "The official-page read is not available.",
    tone: "warning",
    subTab: "Findability",
    provenance: "live",
  },
  machineReadableSpecs: {
    id: "machine-readable-specs",
    spokeId: "specs",
    get label() {
      return `${brandSite()} Spec Block`;
    },
    value: "Loading",
    get detail() {
      return `Reading the ${brandSite()} product pages`;
    },
    tone: "neutral",
    subTab: "Brand-Site Specs",
    provenance: "live",
  },
  missingSchemaFields: {
    id: "missing-schema-fields",
    spokeId: "specs",
    label: "Pages Missing a Spec Block",
    value: "Loading",
    get detail() {
      return `Reading the ${brandSite()} product pages`;
    },
    tone: "warning",
    subTab: "Brand-Site Specs",
    provenance: "live",
  },
  weakestCategoryGap: {
    id: "weakest-category-gap",
    spokeId: "competitors",
    label: "Weakest category: gap to top rival",
    value: "Loading",
    detail: "Reading the AI runs in the selected period",
    tone: "neutral",
    subTab: "Category Battlecards",
    provenance: "live",
  },
  strongestCategorySov: {
    id: "strongest-category-sov",
    spokeId: "competitors",
    get label() {
      return `Strongest category for ${brandName()}`;
    },
    value: "Loading",
    detail: "Reading the AI runs in the selected period",
    tone: "neutral",
    subTab: "Category Battlecards",
    provenance: "live",
  },
  prioritizedFixes: {
    id: "prioritized-fixes",
    spokeId: "suggestions",
    label: "Prioritized Action Items",
    value: "18",
    detail: "Ranked by recovery and visibility impact",
    tone: "warning",
    subTab: "Urgent Interventions",
    provenance: "estimate",
  },
  phaseOneLift: {
    id: "phase-one-lift",
    spokeId: "suggestions",
    label: "Recoverable Revenue",
    get value() {
      return phaseOneLiftEstimate();
    },
    detail: "Phase 1 annual estimate",
    tone: "success",
    subTab: "Revenue Estimates",
    provenance: "estimate",
  },
  enterprisePotential: {
    id: "enterprise-potential",
    spokeId: "suggestions",
    label: "Enterprise GMV Potential",
    get value() {
      return enterprisePotentialEstimate();
    },
    detail: "Annual · full portfolio",
    tone: "success",
    subTab: "Revenue Estimates",
    provenance: "estimate",
  },
  dayNinetyBuyBoxTarget: {
    id: "day-90-buy-box-target",
    spokeId: "roadmap",
    label: "Roadmap",
    value: "30-60-90",
    detail: "The next 90 days of strategy",
    tone: "neutral",
    subTab: "30-60-90 Days",
    provenance: "live",
  },
} satisfies Record<string, CanvasMetric>;

export const fenderWidgetMetrics = Object.values(FENDER_METRICS);
