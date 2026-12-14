import { BRAND } from "@salonstaff/shared";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DOC_LINK, DOC_LIST, DocPage } from "@/components/brand/doc-page";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/data-sources")({
  head: () =>
    seo({
      title: "Data sources",
      description: `The open data ${BRAND.name}'s salon directory and suburb search are built from, and their licences.`,
      path: "/data-sources",
    }),
  component: DataSources,
});

/** One external link. */
function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={DOC_LINK} rel="noopener">
      {children}
    </a>
  );
}

/**
 * The open data the directory and suburb search are built from (D-09), credited as their licences
 * ask. Every footer links here (D-69). Keep it in step with tools/directory/README.md.
 */
function DataSources() {
  return (
    <DocPage
      overline="Legal"
      title="Data sources"
      description={`The open data ${BRAND.name}'s salon directory and suburb search are built from.`}
    >
      <ul className={DOC_LIST}>
        <li>
          Business listings include data from the{" "}
          <Out href="https://overturemaps.org">Overture Maps Foundation</Out>, under the{" "}
          <Out href="https://cdla.dev/permissive-2-0/">CDLA Permissive 2.0</Out> licence.
        </li>
        <li>
          Suburbs and postcodes include data from the{" "}
          <Out href="https://www.abs.gov.au">Australian Bureau of Statistics</Out>, under{" "}
          <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>.
        </li>
        <li>
          Business numbers (ABNs) include data from the{" "}
          <Out href="https://abr.business.gov.au">Australian Business Register</Out>, under{" "}
          <Out href="https://creativecommons.org/licenses/by/3.0/au/">CC BY 3.0 AU</Out>.
        </li>
      </ul>
    </DocPage>
  );
}
