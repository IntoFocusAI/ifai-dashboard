"use client";

import { ComboShell } from "@/components/combo/ComboShell";
import { FenderBrandCanvas } from "@/components/v3/FenderBrandCanvas";
import { useCanvasMenu } from "@/components/v3/useCanvasMenu";
import type { SwitcherClient } from "@/lib/auth/client-access";
import type { CanvasSpec, CanvasUserMenu } from "@/lib/canvas-sdk/types";

type Props = {
  userMenu: CanvasUserMenu | null;
  viewerId?: string;
  switcherClients: SwitcherClient[];
};

const renderCombo = (spec: CanvasSpec) => <ComboShell spec={spec} />;

/**
 * The Combo dashboard reads exactly what the canvas reads: FenderBrandCanvas builds the same
 * CanvasSpec (hub, spokes, priorities, metrics) and hands it to the Combo layout instead.
 */
export function ComboDashboard({ userMenu, viewerId, switcherClients }: Props) {
  const { menu, viewer } = useCanvasMenu(userMenu, viewerId);
  return (
    <FenderBrandCanvas
      userMenu={menu}
      viewerId={viewer}
      switcherClients={switcherClients}
      renderSpec={renderCombo}
    />
  );
}
