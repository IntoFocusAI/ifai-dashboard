import { redirect } from "next/navigation";
import { ComboDashboard } from "@/components/combo/ComboDashboard";
import { DashboardAuthView } from "@/components/dashboard/DashboardAuthView";
import { DashboardOrgPlaceholder } from "@/components/dashboard/DashboardOrgPlaceholder";
import { COMBO_DASHBOARD_PATH } from "@/lib/auth/dashboard-path";
import { resolveDashboardGate } from "@/lib/auth/dashboard-gate";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The Combo dashboard: the canvas's data and login gate, laid out as pages and cards.
 * The gate is the one `/dashboard` uses; Log in and brand redirects return here.
 */
export default async function ComboDashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const gate = await resolveDashboardGate(await searchParams, COMBO_DASHBOARD_PATH);

  if (gate.kind === "login") return <DashboardAuthView mode="login" next={gate.next} />;
  if (gate.kind === "redirect") redirect(`${COMBO_DASHBOARD_PATH}${gate.search}`);
  if (gate.kind === "no-access") {
    return (
      <DashboardOrgPlaceholder
        {...gate.userMenu}
        title="No access yet"
        hint="You are signed in, but your login is not linked to a brand yet. Ask your IntoFocus contact to add you."
      />
    );
  }
  return (
    <ComboDashboard
      userMenu={gate.userMenu}
      viewerId={gate.userMenu?.email}
      switcherClients={gate.switcherClients}
    />
  );
}
