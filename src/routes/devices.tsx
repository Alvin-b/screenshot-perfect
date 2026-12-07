import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/paygo/workspace";

export const Route = createFileRoute("/devices")({
  head: () => ({
    meta: [
      { title: "KoraPay | Managed device fleet" },
      { name: "description", content: "Android device enrollment, offline lease status, and test-only policy checks." },
      { property: "og:title", content: "KoraPay | Managed device fleet" },
      { property: "og:description", content: "Android device enrollment, offline lease status, and test-only policy checks." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DevicesPage,
});

function DevicesPage() {
  return <Workspace section="devices" />;
}