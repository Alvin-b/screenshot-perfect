import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/paygo/workspace";

export const Route = createFileRoute("/governance")({
  head: () => ({
    meta: [
      { title: "KoraPay | Audit and staff access" },
      { name: "description", content: "Staff roles and audit history for responsible device-financing operations." },
      { property: "og:title", content: "KoraPay | Audit and staff access" },
      { property: "og:description", content: "Staff roles and audit history for responsible device-financing operations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GovernancePage,
});

function GovernancePage() {
  return <Workspace section="governance" />;
}