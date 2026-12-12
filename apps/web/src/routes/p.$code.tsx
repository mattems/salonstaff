import { BRAND, SHARE_PAGE_STYLE_VALUES, type SharePageStyle } from "@salonstaff/shared";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { SharePage } from "@/components/share-page";
import { api, unwrap } from "@/lib/api";
import { roleLabel } from "@/lib/format";
import { seo } from "@/lib/seo";

const isStyle = (value: unknown): value is SharePageStyle =>
  SHARE_PAGE_STYLE_VALUES.includes(value as SharePageStyle);

/**
 * A job seeker's share page (D-13): reached only by the link they posted, never indexed. It looks
 * the way they chose (D-60), in its own frame.
 */
export const Route = createFileRoute("/p/$code")({
  validateSearch: (search: Record<string, unknown>): { style?: SharePageStyle } =>
    isStyle(search.style) ? { style: search.style } : {},
  loader: async ({ params }) => {
    const result = await api.GET("/v1/profiles/{code}", {
      params: { path: { code: params.code } },
    });
    if (result.response.status === 404) throw notFound();
    return unwrap(result);
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return seo({ title: "Profile not found", noindex: true });
    const p = loaderData.profile;
    const roles = p.roles.map(roleLabel).join(", ");
    return seo({
      title: `${loaderData.name}${p.headline ? `: ${p.headline}` : ""}`,
      description: `${roles} in ${p.suburb} ${p.state}. See ${p.firstName}'s work, experience and endorsements on ${BRAND.name}.`,
      path: `/p/${params.code}`,
      image: p.photoUrl,
      ogType: "article",
      noindex: true,
    });
  },
  component: SharedProfile,
});

function SharedProfile() {
  const shared = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  // `?style=` shows another style without saving it: the job seeker trying them on (D-60).
  const { style } = Route.useSearch();
  return <SharePage shared={shared} me={me} style={style ?? shared.style} />;
}
