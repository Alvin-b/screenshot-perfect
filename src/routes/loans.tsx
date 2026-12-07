import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/paygo/workspace";

export const Route = createFileRoute("/loans")({
  head: () => ({
    meta: [
      { title: "KoraPay | Loans and schedules" },
      { name: "description", content: "Loan account balances and agreed installment schedules for PAYGo financing." },
      { property: "og:title", content: "KoraPay | Loans and schedules" },
      { property: "og:description", content: "Loan account balances and agreed installment schedules for PAYGo financing." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoansPage,
});

function LoansPage() {
  return <Workspace section="loans" />;
}