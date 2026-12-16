import { createFileRoute, notFound } from "@tanstack/react-router";
import { nameOf } from "@/components/applicant-bits";
import { ApplicantProfile } from "@/components/applicant-profile";
import { api, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";

/**
 * One application: the applicant's whole profile, as beside the applicants list (D-77), on a page
 * of its own. The conversation with them is on the Messages page (D-19).
 */
export const Route = createFileRoute("/employer/$salonId/applications/$id")({
  loader: async ({ params }) => {
    const result = await api.GET("/v1/employer/salons/{salonId}/applications/{id}", {
      params: { path: { salonId: params.salonId, id: params.id } },
    });
    if (result.response.status === 404) throw notFound();
    const applicant = unwrap(result);
    // Their full profile with it, unless they've deleted their account.
    const full = applicant.candidate
      ? await api.GET("/v1/employer/salons/{salonId}/candidates/{userId}", {
          params: { path: { salonId: params.salonId, userId: applicant.candidateId } },
        })
      : undefined;
    return { applicant, candidate: full?.data };
  },
  head: ({ loaderData }) => {
    const person = loaderData?.applicant.candidate;
    return privatePage(person ? `${person.firstName} ${person.lastName}` : "Application");
  },
  component: ApplicationPage,
});

function ApplicationPage() {
  const { applicant, candidate } = Route.useLoaderData();
  const { salonId } = Route.useParams();
  return (
    <div className="max-w-3xl">
      <ApplicantProfile
        page
        salonId={salonId}
        salonName={applicant.salon.name}
        candidateId={applicant.candidateId}
        name={nameOf(applicant)}
        photoUrl={applicant.candidate?.photoUrl ?? null}
        person={applicant.candidate}
        verification={applicant.verification}
        full={candidate}
        application={{
          id: applicant.id,
          status: applicant.status,
          jobId: applicant.job.id,
          jobTitle: applicant.job.title,
          createdAt: applicant.createdAt,
          coverNote: applicant.coverNote,
        }}
      />
    </div>
  );
}
