import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/paygo/workspace";

export const Route = createFileRoute("/sms")({
  head: () => ({
    meta: [
      { title: "KoraPay | Borrower reminders" },
      { name: "description", content: "Draft repayment reminders for PAYGo borrowers, with delivery kept separate." },
      { property: "og:title", content: "KoraPay | Borrower reminders" },
      { property: "og:description", content: "Draft repayment reminders for PAYGo borrowers, with delivery kept separate." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SmsPage,
});

function SmsPage() {
  return <Workspace section="sms" />;
}