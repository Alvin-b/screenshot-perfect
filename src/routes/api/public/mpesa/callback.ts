import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const callbackSchema = z.object({
  requestId: z.string().min(1).max(128),
  receipt: z.string().regex(/^[A-Z0-9]{8,20}$/u),
  amountMinor: z.number().int().positive(),
});

export const Route = createFileRoute("/api/public/mpesa/callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        if (rawBody.length === 0 || rawBody.length > 16_000) {
          return Response.json({ error: "Invalid callback body." }, { status: 400 });
        }

        const secret = process.env["MPESA_CALLBACK_SECRET"]?.trim() ?? "";
        const signature = request.headers.get("x-mpesa-signature")?.trim() ?? "";
        const dpc = await import("@/lib/paygo/dpc.server");
        if (!(await dpc.verifyHmacSha256Hex(rawBody, signature, secret))) {
          return Response.json({ error: "Invalid provider signature." }, { status: 401 });
        }

        let json: unknown;
        try {
          json = JSON.parse(rawBody);
        } catch {
          return Response.json({ error: "Invalid callback JSON." }, { status: 400 });
        }
        const parsed = callbackSchema.safeParse(json);
        if (!parsed.success) {
          return Response.json({ error: "Invalid callback fields." }, { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const existing = await supabaseAdmin
          .from("repayment_requests")
          .select("status, loan_id")
          .eq("id", parsed.data.requestId)
          .maybeSingle();
        if (existing.error !== null || existing.data === null) {
          return Response.json({ error: "Repayment request was not found." }, { status: 404 });
        }
        const confirmed = await supabaseAdmin.rpc("confirm_repayment", {
          _request: parsed.data.requestId,
          _receipt: parsed.data.receipt,
          _amount: parsed.data.amountMinor,
        });
        if (confirmed.error !== null) {
          return Response.json({ error: "Repayment could not be verified." }, { status: 422 });
        }

        const { applyRepaymentDeviceAction } = await import("@/lib/paygo/device-actions.server");
        let deviceAction;
        try {
          deviceAction = await applyRepaymentDeviceAction(
            supabaseAdmin,
            existing.data.loan_id,
            parsed.data.receipt,
          );
        } catch {
          return Response.json(
            { ok: true, deviceAction: "pending_manual_reconciliation" },
            { status: 202, headers: { "Cache-Control": "no-store" } },
          );
        }

        return Response.json(
          {
            ok: true,
            duplicate: existing.data.status === "confirmed",
            deviceAction: deviceAction?.action ?? "no_device",
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
