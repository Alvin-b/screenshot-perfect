import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/paygo/workspace";

export const Route = createFileRoute("/payments")({
  head: () => ({
    meta: [
      { title: "KoraPay | Repayment records" },
      { name: "description", content: "M-Pesa requests and verified repayment history for device-financing accounts." },
      { property: "og:title", content: "KoraPay | Repayment records" },
      { property: "og:description", content: "Repayment requests remain separate from confirmed payment records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PaymentsPage,
});

function PaymentsPage() {
  return <Workspace section="payments" />;
}