import { engineGroup, type EngineGroup } from "@/lib/ai-search/engine-group";
import { sumRoleTallies, type RoleGroupTally } from "@/lib/ai-search/question-role";

/**
 * Decision 228: Unbranded Discovery for one engine group, live web ("search") or model memory
 * ("api"), adding up that group's engine rows exactly as the Engine Comparison table shows them.
 */
export function engineGroupUnbranded(engines: readonly RoleGroupTally[], group: EngineGroup) {
  return sumRoleTallies(
    engines.filter((engine) => engineGroup(engine.key) === group),
    "unbranded_discovery",
  );
}
