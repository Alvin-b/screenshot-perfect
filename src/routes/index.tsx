import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/paygo/workspace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KoraPay | Portfolio overview" },
      { name: "description", content: "Kenya PAYGo portfolio balances, repayment health, and managed Android handsets." },
      { property: "og:title", content: "KoraPay | Portfolio overview" },
      { property: "og:description", content: "A clear view of financed devices, verified repayments, and account health." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <Workspace section="overview" />;
}
