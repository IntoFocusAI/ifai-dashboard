"use client";

import { FenderBrandCanvas } from "@/components/v3/FenderBrandCanvas";
import { useCanvasMenu } from "@/components/v3/useCanvasMenu";
import type { SwitcherClient } from "@/lib/auth/client-access";
import type { CanvasUserMenu } from "@/lib/canvas-sdk/types";

type Props = {
  /** From the server session. Null only in the Playwright run, which reads the browser session instead. */
  userMenu: CanvasUserMenu | null;
  viewerId?: string;
  switcherClients: SwitcherClient[];
};

/** The signed-in canvas. The dashboard page has already checked the login and the brand. */
export function HomeCanvasDynamic({ userMenu, viewerId, switcherClients }: Props) {
  const { menu, viewer } = useCanvasMenu(userMenu, viewerId);
  return <FenderBrandCanvas userMenu={menu} viewerId={viewer} switcherClients={switcherClients} />;
}
