/**
 * Every claim here was checked against the code, the built bundle, or the live
 * database grants before it shipped. Add a claim only after the same check, and
 * leave off anything that is not true today.
 */

export const SECURITY_PATH = "/dashboard/security";

export type SecuritySectionStatus = "live" | "planned" | "undecided";

export type SecurityItem = {
  text: string;
  detail?: string;
};

export type SecuritySection = {
  id: string;
  heading: string;
  status: SecuritySectionStatus;
  items: SecurityItem[];
};

export const SECURITY_PAGE = {
  title: "Security",
  lead: "How IntoFocus protects your brand's data. Everything on this page is in place today.",
  backLabel: "Back to dashboard",
  sections: [
    {
      id: "who-can-see",
      heading: "Who can see your data",
      status: "live",
      items: [
        {
          text: "You must log in to see the dashboard.",
          detail: "Signed out, the dashboard shows only the login screen, and the database returns no client data.",
        },
        {
          text: "Each login sees only its own brand's data.",
          detail: "IntoFocus staff can see every brand.",
        },
        {
          text: "There are three kinds of login: Org User, Org Lead and IntoFocus staff.",
          detail: "Org Users use their brand's dashboard. Org Leads can also add and remove Org Users. Only staff can add an Org Lead.",
        },
        {
          text: "Org Leads can add people only to their own organization, and only as Org Users.",
          detail: "A Lead cannot make anyone a Lead or remove another Lead. The server checks this, and the database enforces it too.",
        },
        {
          text: "A removed login sees no brand data.",
          detail: "The database checks a login's membership on every request, not only when it signs in.",
        },
      ],
    },
    {
      id: "protection",
      heading: "How your data is protected",
      status: "live",
      items: [
        {
          text: "The database itself keeps brands apart, on every client table and view.",
          detail:
            "Each row is checked against your login before it is returned (row-level security), so the separation does not depend on the dashboard's screens getting it right.",
        },
        {
          text: "Without a login, the database gives out no brand data.",
          detail: "The public key a browser uses cannot read or change any brand's data, or run the dashboard's save actions.",
        },
        {
          text: "No secret keys ship in the browser bundle.",
          detail:
            "The browser holds only the public key. The one server key that can manage users stays on the server, and makes a change only after checking that you are staff or a Lead of that organization.",
        },
        {
          text: "Your browser receives only your own brand's settings.",
          detail: "Signed out, it receives none.",
        },
        {
          text: "No brand's data is built into the shared browser code.",
          detail: "Brand data reaches your browser only from the server, after your login is checked.",
        },
        {
          text: "Your password is not stored by IntoFocus.",
          detail: "Passwords are kept and checked by our sign-in service. New users choose their own password from an invite link.",
        },
        { text: "IntoFocus's internal notes never appear in your evidence views." },
      ],
    },
    {
      id: "checks",
      heading: "How we check it",
      status: "live",
      items: [
        {
          text: "Automated database tests run on every proposed database change.",
          detail:
            "They build a private copy of the database with made-up brands, sign in as every kind of login, and fail if anyone can read a brand that is not theirs. They never touch live client data.",
        },
        {
          text: "Every proposed change to the dashboard runs the automated test suite.",
          detail: "It includes a check that fails if any change would put a brand's data in the shared browser code.",
        },
        {
          text: "Browser tests sign in with test logins for two brands.",
          detail:
            "They open every page, panel and download as one brand and confirm nothing from the other brand appears on screen, in the data or in downloads. They also confirm an Org Lead cannot see or add users in another brand.",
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
      if ("detail" in item && item.detail) out.push(item.detail);
    }
  }
  out.push(SECURITY_PAGE.backLabel);
  return out;
}
