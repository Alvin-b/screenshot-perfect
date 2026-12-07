import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const enrollmentSchema = z.object({
  enrollmentToken: z.string().min(1).max(128),
  model: z.string().max(100).default("Android device"),
  androidVersion: z.string().max(40).default(""),
  appVersion: z.string().max(40).default(""),
  serialNumber: z.string().trim().min(1).max(128),
  imei: z
    .string()
    .trim()
    .regex(/^[0-9]{14,17}$/),
});

export const Route = createFileRoute("/api/public/dpc/enroll")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const dpc = await import("@/lib/paygo/dpc.server");
        const parsed = await dpc.readJsonBody(request, enrollmentSchema);
        if (parsed === null) {
          return Response.json({ error: "Invalid enrollment request." }, { status: 400 });
        }

        try {
          const result = await dpc.claimDpcEnrollment(parsed);
          return Response.json(result, {
            headers: { "Cache-Control": "no-store" },
          });
        } catch {
          return Response.json({ error: "Enrollment code was rejected." }, { status: 401 });
        }
      },
    },
  },
});
