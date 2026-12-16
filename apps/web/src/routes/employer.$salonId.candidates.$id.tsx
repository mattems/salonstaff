import { createFileRoute, notFound } from "@tanstack/react-router";
import { ApplicantProfile } from "@/components/applicant-profile";
import { api, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";

/**
 * Someone's whole profile on a page of its own: the same as beside the applicants list or a
 * conversation (D-77), with every application they've made to this salon.
 */
export const Route = createFileRoute("/employer/$salonId/candidates/$id")({
  loader: async ({ params }) => {
    const result = await api.GET("/v1/employer/salons/{salonId}/candidates/{userId}", {
      params: { path: { salonId: params.salonId, userId: params.id } },
    });
    if (result.response.status === 404) throw notFound();
    return unwrap(result);
  },
  head: ({ loaderData }) =>
    privatePage(
      loaderData ? `${loaderData.profile.firstName} ${loaderData.profile.lastName}` : "Candidate",
    ),
  component: Candidate,
});

function Candidate() {
  const candidate = Route.useLoaderData();
  const { salonId } = Route.useParams();
  const p = candidate.profile;
  return (
    <div className="max-w-3xl">
      <ApplicantProfile
        page
        salonId={salonId}
        candidateId={candidate.id}
        name={`${p.firstName} ${p.lastName}`}
        photoUrl={p.photoUrl}
        person={{
          id: candidate.id,
          firstName: p.firstName,
          lastName: p.lastName,
          headline: p.headline,
          photoUrl: p.photoUrl,
          suburb: p.suburb,
          state: p.state,
          roles: p.roles,
          yearsExperience: p.yearsExperience,
          rightToWork: p.rightToWork,
        }}
        verification={candidate.verification}
        full={candidate}
      />
    </div>
  );
}
