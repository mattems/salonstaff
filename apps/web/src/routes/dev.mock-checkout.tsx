import { createFileRoute } from "@tanstack/react-router";
import { MockPage, requireLocal } from "@/components/dev-mock";
import { api, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";

interface MockSearch {
  ref?: string | undefined;
  /** The page to come back to: the job paid for. */
  back?: string | undefined;
}

/** Local only: stands in for Stripe Checkout. */
export const Route = createFileRoute("/dev/mock-checkout")({
  validateSearch: (search: Record<string, unknown>): MockSearch => ({
    ref: typeof search.ref === "string" ? search.ref : undefined,
    // Only a page of the salon area: never somewhere else.
    back:
      typeof search.back === "string" && search.back.startsWith("/employer/")
        ? search.back
        : undefined,
  }),
  loader: requireLocal,
  head: () => privatePage("Mock checkout"),
  component: MockCheckout,
});

function MockCheckout() {
  const { ref, back } = Route.useSearch();
  const finish = (outcome: "paid" | "cancelled") => async () => {
    unwrap(
      await api.POST("/v1/dev/checkout/{ref}", {
        params: { path: { ref: ref ?? "" } },
        body: { outcome },
      }),
    );
    // As Stripe does: a full page load back, with how it went.
    const to = new URL(back ?? "/employer", window.location.origin);
    to.searchParams.set("payment", outcome === "paid" ? "success" : "cancelled");
    window.location.href = to.toString();
  };
  return (
    <MockPage
      title="Mock checkout"
      description={`Local stand-in for Stripe Checkout (reference ${ref ?? "missing"}). Pay grants what was bought.`}
      choices={[
        { label: "Pay", primary: true, run: finish("paid") },
        { label: "Cancel", run: finish("cancelled") },
      ]}
    />
  );
}
