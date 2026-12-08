"use client";

import Link from "next/link";
import { Tags } from "lucide-react";
import { useStaffViewer } from "@/components/staff/useStaffViewer";
import { activeClientKey, clientHref } from "@/lib/client/active-client";
import { BRAND_FAMILY_PATH } from "@/lib/client/brand-family-path";

/** The user-menu link to the staff Brand family page (X-40). Renders nothing for anyone else. */
export function BrandFamilyMenuLink() {
  const staff = useStaffViewer();

  if (!staff) return null;
  const href = clientHref(activeClientKey(), BRAND_FAMILY_PATH);
  return (
    <Link href={href} role="menuitem" className="user-menu-item user-menu-item-link" data-brand-family-link="">
      <Tags size={14} aria-hidden />
      <span>Brand family</span>
    </Link>
  );
}
