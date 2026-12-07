import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/paygo/workspace";

export const Route = createFileRoute("/kyc")({
  head: () => ({
    meta: [
      { title: "KoraPay | Customer applications" },
      { name: "description", content: "Customer financing applications held for staff review and affordability checks." },
      { property: "og:title", content: "KoraPay | Customer applications" },
      { property: "og:description", content: "Customer financing applications held for staff review and affordability checks." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: KycPage,
});

function KycPage() {
  return <Workspace section="kyc" />;
}