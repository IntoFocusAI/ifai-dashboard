import "@/lib/canvas-sdk/canvas-sdk.css";
import "@/components/staff/sites-to-review.css";
import { ThemedMain } from "@/components/theme/ThemedMain";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DASHBOARD_PATH } from "@/lib/auth/dashboard-path";
import { clientHref, type ClientKey } from "@/lib/client/active-client";

/**
 * What anyone but IntoFocus staff sees on a staff page, for example a client user who opens a
 * forwarded link (decision 85). No list, no count, no client data.
 */
export function StaffOnlyNotice({
  client,
  title = "Sites to review",
}: {
  client: ClientKey;
  title?: string;
}) {
  const href = clientHref(client, DASHBOARD_PATH);
  return (
    <ThemedMain className="ifai-canvas sites-review-page" data-staff-only="">
      <div className="sites-review-card">
        <header className="sites-review-header">
          <h1>{title}</h1>
          <div className="sites-review-actions">
            <Link
              href={href}
              className="sites-review-back"
            >
              <ArrowLeft size={14} aria-hidden />
              <span>Back to dashboard</span>
            </Link>
          </div>
        </header>
        <p className="sites-review-staff-only" role="status">
          This page is for IntoFocus staff.
        </p>
      </div>
    </ThemedMain>
  );
}
