import { tabSlug } from "@/lib/canvas-sdk/canvas-url-state";

/**
 * The dashboard path a Priorities card opens: its spoke and tab, or the Priorities view when it
 * has no spoke. The default client has no `client` parameter, as evidenceHref writes it.
 */
export function priorityActionPath(
  item: { spokeId?: string; subTab?: string },
  clientKey: string,
  defaultKey: string,
): string {
  const params = new URLSearchParams();
  if (clientKey !== defaultKey) params.set("client", clientKey);
  if (item.spokeId) {
    params.set("spoke", item.spokeId);
    if (item.subTab) params.set("tab", tabSlug(item.subTab));
  } else {
    params.set("priorities", "1");
  }
  return `/dashboard?${params.toString()}`;
}
