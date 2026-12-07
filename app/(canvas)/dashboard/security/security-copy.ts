/**
 * Security overview copy for /dashboard/security (X-29).
 * Every application and database control listed here was verified against the
 * codebase, migrations, build checks, or automated tests; transport and storage
 * encryption reflects hosted platform defaults (HTTPS/TLS and managed database
 * encryption at rest). Leave off any certification or control not in place today.
 */

export const SECURITY_PATH = "/dashboard/security";

export type SecuritySectionStatus = "live" | "planned" | "undecided";

export type SecurityItem = {
  text: string;
  detail: string;
};

export type SecuritySection = {
  id: string;
  heading: string;
  status: SecuritySectionStatus;
  items: SecurityItem[];
};

export const SECURITY_PAGE = {
  title: "Security",
  lead: "How IntoFocus protects your brand's data, enforces access controls, and verifies tenant isolation.",
  backLabel: "Back to dashboard",
  sections: [
    {
      id: "access-control",
      heading: "Access control",
      status: "live",
      items: [
        {
          text: "Authenticated access required",
          detail:
            "Every dashboard view, CSV export, and saved action requires an active account session. Signed-out visitors see only the login screen and receive no brand data or configuration.",
        },
        {
          text: "Role-based access control",
          detail:
            "Access is governed by three roles: Org User, Org Lead, and IntoFocus Staff. Org Users work within their assigned brand. Org Leads also invite and remove Org Users for their own brand, and cannot assign, modify, or remove Org Leads or access other brands. IntoFocus Staff hold platform-level access to operate, configure, and support client workspaces, and are the only role permitted to assign Org Leads.",
        },
        {
          text: "Immediate access revocation",
          detail:
            "Brand access is verified by the database on every request, not only at login. Removing a user immediately ends their access to that brand's data.",
        },
        {
          text: "Managed authentication",
          detail:
            "Passwords are managed and verified by a dedicated authentication service rather than stored in IntoFocus application tables. Invited users set their own password directly from an invite link.",
        },
      ],
    },
    {
      id: "data-isolation",
      heading: "Data isolation and architecture",
      status: "live",
      items: [
        {
          text: "Database-enforced tenant isolation",
          detail:
            "Row-level security enforces brand boundaries across every client table and view directly in the database. Every query is checked against the active user's membership before data is returned, independent of dashboard interface logic.",
        },
        {
          text: "Transport and storage security",
          detail:
            "Traffic between your browser, the dashboard, and the database is encrypted in transit over HTTPS/TLS. Stored brand data is encrypted at rest within our managed database infrastructure.",
        },
        {
          text: "Authenticated data delivery and exports",
          detail:
            "Brand data, configuration, and CSV exports are delivered from the server only after verifying the user's session and brand access. Shared application files sent to the browser contain no client-specific data.",
        },
        {
          text: "Server-side privilege boundaries",
          detail:
            "Browser sessions use non-administrative credentials scoped to the signed-in user. Administrative actions, including user management, execute exclusively on the server with restricted server-side credentials after verifying the user's session and role. Database policies enforce matching brand and role restrictions.",
        },
      ],
    },
    {
      id: "verification",
      heading: "Verification and testing",
      status: "live",
      items: [
        {
          text: "Automated database isolation tests",
          detail:
            "Every proposed database change runs an automated test suite against an isolated test database populated with synthetic brands. Tests verify every role and table to confirm that no user can read or modify another brand's data, without touching production data.",
        },
        {
          text: "Automated application and build checks",
          detail:
            "Every proposed change to the dashboard runs automated tests, including checks that fail if any brand's data or configuration could be included in shared browser code.",
        },
        {
          text: "Multi-tenant browser testing",
          detail:
            "Automated browser tests sign in across separate test brands and inspect pages, panels, network responses, CSV exports, and user management to confirm that one brand cannot view or manage another.",
        },
      ],
    },
  ] satisfies SecuritySection[],
};

/** Every string the page shows, in reading order. */
export function securityPageStrings(): string[] {
  const out = [SECURITY_PAGE.title, SECURITY_PAGE.lead];
  for (const section of SECURITY_PAGE.sections) {
    out.push(section.heading);
    for (const item of section.items) {
      out.push(item.text);
      if (item.detail) out.push(item.detail);
    }
  }
  out.push(SECURITY_PAGE.backLabel);
  return out;
}
