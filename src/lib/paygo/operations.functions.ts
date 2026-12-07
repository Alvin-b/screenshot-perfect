import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Tables } from "@/integrations/supabase/types";
import { canManageStaff, lockDecision, loanPosition, matchesVerifiedFirstAdmin, money, phoneSchema } from "./rules";
import type { SafetyEvidence } from "./rules";
import testApk from "@/assets/korapay-device-guard-test.apk.asset.json";

const idSchema = z.object({ id: z.string().min(1).max(128) });
const loanInputSchema = z
  .object({
    borrower: z.string().trim().min(2).max(100),
    phone: phoneSchema,
    model: z.string().trim().min(2).max(80),
    total: z.number().int().positive().max(1_000_000),
    installment: z.number().int().positive(),
    cadence: z.enum(["daily", "weekly", "monthly"]),
    started_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
    grace_days: z.number().int().min(0).max(30),
  })
  .refine((value) => value.installment <= value.total, {
    message: "The installment cannot exceed the financed total.",
  });
const applicationInputSchema = z.object({
  applicant: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  model: z.string().trim().min(2).max(80),
  region: z.string().trim().min(2).max(64).default("Kenya"),
  amount: z.number().int().positive().max(1_000_000),
  notes: z.string().trim().max(1000).default(""),
});
const deviceTestInputSchema = z.object({
  id: z.string().min(1).max(128),
  action: z.enum(["LOCK", "UNLOCK", "GRACE_WARNING"]),
  reason: z.string().trim().min(8).max(240),
  consented: z.boolean(),
  noticeDelivered: z.boolean(),
  disputed: z.boolean(),
  emergencyTested: z.boolean(),
  paymentAccessTested: z.boolean(),
});
const offlineCodeInputSchema = z.object({
  deviceId: z.string().min(1).max(128),
  extensionDays: z.number().int().min(1).max(90),
});
const repaymentInputSchema = z.object({
  loanId: z.string().min(1).max(128),
  amount: z.number().int().positive(),
  phone: phoneSchema,
});
const staffAccessInputSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["super_admin", "risk_officer", "field_agent", "auditor"]),
  status: z.enum(["active", "suspended"]),
});

type PortfolioData = {
  access: "pending" | "active";
  role: string | null;
  loans: Array<Tables<"loans">>;
  devices: Array<Tables<"devices">>;
  requests: Array<Tables<"repayment_requests">>;
  payments: Array<Tables<"payments">>;
  tests: Array<Tables<"device_tests">>;
  applications: Array<Tables<"kyc_applications">>;
  reminders: Array<Tables<"sms_reminders">>;
  audit: Array<Tables<"audit_logs">>;
  paymentsReady: boolean;
  riskReady: boolean;
};

export const loadPortfolio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PortfolioData> => {
    let roleResult = await context.supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (roleResult.error !== null) {
      throw new Error("Workspace access could not be checked.");
    }

    if (
      roleResult.data?.status === "pending" &&
      matchesVerifiedFirstAdmin(context.claims["email"], context.claims["email_verified"])
    ) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const bootstrap = await supabaseAdmin.rpc("bootstrap_paygo_first_admin", {
        _target_uid: context.userId,
      });
      if (bootstrap.error !== null) {
        throw new Error("Initial administrator access could not be activated.");
      }
      if (bootstrap.data) {
        roleResult = await context.supabase
          .from("user_roles")
          .select("role, status")
          .eq("user_id", context.userId)
          .maybeSingle();
        if (roleResult.error !== null) {
          throw new Error("Workspace access could not be checked.");
        }
      }
    }

    if (roleResult.data === null || roleResult.data.status !== "active") {
      return {
        access: "pending",
        role: roleResult.data?.role ?? null,
        loans: [],
        devices: [],
        requests: [],
        payments: [],
        tests: [],
        applications: [],
        reminders: [],
        audit: [],
        paymentsReady: false,
        riskReady: false,
      };
    }

    const [loans, devices, requests, payments, tests, applications, reminders, audit] =
      await Promise.all([
        context.supabase.from("loans").select("*").order("created_at", { ascending: false }).limit(100),
        context.supabase.from("devices").select("*").order("created_at", { ascending: false }).limit(100),
        context.supabase
          .from("repayment_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        context.supabase.from("payments").select("*").order("confirmed_at", { ascending: false }).limit(100),
        context.supabase.from("device_tests").select("*").order("created_at", { ascending: false }).limit(100),
        context.supabase
          .from("kyc_applications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        context.supabase
          .from("sms_reminders")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        context.supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100),
      ]);

    if (
      loans.error !== null ||
      devices.error !== null ||
      requests.error !== null ||
      payments.error !== null ||
      tests.error !== null ||
      applications.error !== null ||
      reminders.error !== null ||
      audit.error !== null
    ) {
      throw new Error("Some workspace records could not be loaded.");
    }

    return {
      access: "active",
      role: roleResult.data.role,
      loans: loans.data ?? [],
      devices: devices.data ?? [],
      requests: requests.data ?? [],
      payments: payments.data ?? [],
      tests: tests.data ?? [],
      applications: applications.data ?? [],
      reminders: reminders.data ?? [],
      audit: audit.data ?? [],
      paymentsReady: false,
      riskReady: false,
    };
  });

export type StaffMemberSummary = {
  userId: string;
  email: string | null;
  emailVerified: boolean;
  role: string;
  status: string;
};

export const loadStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Array<StaffMemberSummary>> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before managing staff access.");
    }
    await requireActiveRole(context.supabase, context.userId, ["super_admin"]);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [roles, accounts] = await Promise.all([
      supabaseAdmin
        .from("user_roles")
        .select("user_id, role, status")
        .order("created_at", { ascending: true })
        .limit(100),
      supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 100 }),
    ]);
    if (roles.error !== null || accounts.error !== null) {
      throw new Error("Staff access could not be loaded.");
    }

    const accountsById = new Map(accounts.data.users.map((account) => [account.id, account]));
    return roles.data.map((staff) => {
      const account = accountsById.get(staff.user_id);
      return {
        userId: staff.user_id,
        email: account?.email ?? null,
        emailVerified: account?.email_confirmed_at !== null && account?.email_confirmed_at !== undefined,
        role: staff.role,
        status: staff.status,
      };
    });
  });

export const updateStaffAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(staffAccessInputSchema)
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before managing staff access.");
    }
    const actorRole = await requireActiveRole(context.supabase, context.userId, ["super_admin"]);
    if (!canManageStaff(actorRole, context.userId, data.userId)) {
      throw new Error("Administrators cannot change their own access.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const updated = await supabaseAdmin.rpc("manage_paygo_staff", {
      _actor_uid: context.userId,
      _target_uid: data.userId,
      _role: data.role,
      _status: data.status,
    });
    if (updated.error !== null) {
      throw new Error("Staff access could not be updated. Verify the email and keep one active administrator.");
    }
    return { ok: true };
  });

export const createLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(loanInputSchema)
  .handler(async ({ data, context }): Promise<{ id: string; deviceId: string; code: string }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, [
      "super_admin",
      "risk_officer",
      "field_agent",
    ]);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("create_paygo_loan", {
      _owner_id: context.userId,
      _assigned_agent_id: context.userId,
      _borrower: data.borrower,
      _phone: data.phone,
      _model: data.model,
      _total_minor: data.total * 100,
      _installment_minor: data.installment * 100,
      _cadence: data.cadence,
      _started_on: data.started_on,
      _grace_days: data.grace_days,
    });

    if (result.error !== null) {
      throw new Error("Financing account could not be saved.");
    }
    const saved = result.data?.[0];
    if (saved === undefined) {
      throw new Error("Financing account could not be saved.");
    }

    return { id: saved.out_loan_id, deviceId: saved.out_device_id, code: saved.out_code };
  });

export const saveApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(applicationInputSchema)
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, [
      "super_admin",
      "risk_officer",
      "field_agent",
    ]);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin
      .from("kyc_applications")
      .insert({
        owner_id: context.userId,
        assigned_agent_id: context.userId,
        applicant: data.applicant,
        phone: data.phone,
        model: data.model,
        region: data.region,
        currency: "KES",
        requested_minor: data.amount * 100,
        notes: data.notes,
        submitted_by: context.userId,
      })
      .select("id")
      .single();

    if (saved.error !== null || saved.data === null) {
      throw new Error("Application could not be saved.");
    }
    return { id: saved.data.id };
  });

export const draftReminder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(idSchema)
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, [
      "super_admin",
      "risk_officer",
      "field_agent",
    ]);

    const found = await context.supabase.from("loans").select("*").eq("id", data.id).single();
    if (found.error !== null || found.data === null) {
      throw new Error("Loan account was not found in your workspace.");
    }

    const position = loanPosition(found.data);
    const body = `Hello ${found.data.borrower}, your ${found.data.code} installment is ${money(position.installmentDue, found.data.currency)}. Contact KoraPay to confirm repayment details.`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin.from("sms_reminders").insert({
      owner_id: context.userId,
      assigned_agent_id: context.userId,
      loan_id: found.data.id,
      body,
      status: "draft",
    });
    if (saved.error !== null) {
      throw new Error("Reminder could not be saved as a draft.");
    }
    return { ok: true };
  });

export const runDeviceTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(deviceTestInputSchema)
  .handler(async ({ data, context }): Promise<{ result: string; blockers: Array<string> }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, [
      "super_admin",
      "risk_officer",
      "field_agent",
    ]);

    const deviceResult = await context.supabase.from("devices").select("*").eq("id", data.id).single();
    if (deviceResult.error !== null || deviceResult.data === null) {
      throw new Error("Device was not found in your workspace.");
    }
    const loanResult = await context.supabase
      .from("loans")
      .select("*")
      .eq("id", deviceResult.data.loan_id)
      .single();
    if (loanResult.error !== null || loanResult.data === null) {
      throw new Error("Linked loan account was not found.");
    }

    const pending = await context.supabase
      .from("repayment_requests")
      .select("id")
      .eq("loan_id", loanResult.data.id)
      .in("status", ["created", "pending", "review"]);
    if (pending.error !== null) {
      throw new Error("Repayment status could not be checked.");
    }

    const heartbeatFresh =
      deviceResult.data.last_seen !== null &&
      Date.now() - Date.parse(deviceResult.data.last_seen) < 300_000;
    const evidence: SafetyEvidence = {
      consented: data.consented,
      noticeDelivered: data.noticeDelivered,
      disputed: data.disputed,
      pendingPayment: pending.data !== null && pending.data.length > 0,
      emergencyTested: data.emergencyTested,
      paymentAccessTested: data.paymentAccessTested,
      enrolled: deviceResult.data.enrollment_status === "enrolled",
      heartbeatFresh,
    };
    const decision = lockDecision(loanResult.data, evidence);
    const balance = Math.max(0, loanResult.data.total_minor - loanResult.data.paid_minor);
    const result =
      data.action === "LOCK"
        ? decision.eligible
          ? "eligible_test_only"
          : "blocked"
        : data.action === "UNLOCK"
          ? balance === 0
            ? "eligible_test_only"
            : "verified_repayment_required"
          : "warning_test_only";

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin.from("device_tests").insert({
      owner_id: context.userId,
      assigned_agent_id: context.userId,
      device_id: deviceResult.data.id,
      action: data.action,
      reason: data.reason,
      result,
      evidence: {
        ...evidence,
        mode: "test",
        canDispatch: false,
      },
    });
    if (saved.error !== null) {
      throw new Error("Policy test could not be recorded.");
    }

    return { result, blockers: decision.blockers };
  });

export const createDeviceEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(idSchema)
  .handler(async ({ data, context }): Promise<{ deviceId: string; qrPayload: string; expiresAt: string }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, ["super_admin", "risk_officer"]);

    const request = getRequest();
    const appOrigin = new URL(request.url).origin;
    const apkUrl = new URL(testApk.url, appOrigin).toString();
    const apkChecksum = process.env["DPC_APK_CHECKSUM"]?.trim();
    if (apkChecksum === undefined || apkChecksum.length === 0) {
      throw new Error("The test APK must be hosted at a public HTTPS address before enrollment QR codes can be created.");
    }
    if (!apkUrl.startsWith("https://") || !/^[A-Za-z0-9_-]{40,60}$/u.test(apkChecksum)) {
      throw new Error("The Android test package URL or checksum is not valid.");
    }

    const deviceResult = await context.supabase.from("devices").select("*").eq("id", data.id).single();
    if (deviceResult.error !== null || deviceResult.data === null) {
      throw new Error("Device was not found in your workspace.");
    }
    const apiBaseUrl = appOrigin;
    const { createOpaqueToken, sha256Hex } = await import("./dpc.server");
    const enrollmentToken = createOpaqueToken();
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    const loanResult = await context.supabase
      .from("loans")
      .select("grace_days")
      .eq("id", deviceResult.data.loan_id)
      .single();
    if (loanResult.error !== null || loanResult.data === null) {
      throw new Error("The device's loan schedule could not be loaded.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const tokenSaved = await supabaseAdmin.from("dpc_enrollment_tokens").insert({
      token_hash: await sha256Hex(enrollmentToken),
      device_id: deviceResult.data.id,
      created_by_uid: context.userId,
      expires_at: expiresAt,
      paid_until:
        deviceResult.data.paid_until ?? new Date(Date.now() + 7 * 86_400_000).toISOString(),
      lease_seq: deviceResult.data.lease_seq,
      grace_hours: loanResult.data.grace_days * 24,
    });
    if (tokenSaved.error !== null) {
      throw new Error("A one-time enrollment code could not be created.");
    }

    const qrPayload = {
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME":
        "com.korapay.paygo.dpc/.PaygoDeviceAdminReceiver",
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": apkUrl,
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM": apkChecksum,
      "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": true,
      "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
        deviceId: deviceResult.data.id,
        apiBaseUrl,
        enrollmentToken,
      },
    };

    return { deviceId: deviceResult.data.id, qrPayload: JSON.stringify(qrPayload), expiresAt };
  });

export const createOfflineUnlockCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(offlineCodeInputSchema)
  .handler(async ({ data, context }): Promise<{ unlockPin: string; extensionDays: number }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, ["super_admin", "risk_officer"]);

    const deviceResult = await context.supabase.from("devices").select("*").eq("id", data.deviceId).single();
    if (
      deviceResult.error !== null ||
      deviceResult.data === null ||
      deviceResult.data.enrollment_status !== "enrolled"
    ) {
      throw new Error("Offline codes are available only for actively enrolled test devices.");
    }

    const { createOfflineUnlockPin, sha256Hex } = await import("./dpc.server");
    const result = await createOfflineUnlockPin(
      deviceResult.data.id,
      deviceResult.data.lease_seq,
      data.extensionDays,
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const audit = await supabaseAdmin.from("audit_logs").insert({
      owner_id: context.userId,
      actor_uid: context.userId,
      actor_role: "risk_officer",
      action: "DPC_OFFLINE_UNLOCK_CODE_ISSUED",
      target_id: deviceResult.data.id,
      summary: `Offline extension code prepared for ${data.extensionDays} days. The code is not stored.`,
      payload_digest: await sha256Hex(`${deviceResult.data.id}:${result.unlockPin}`),
    });
    if (audit.error !== null) {
      throw new Error("Offline code could not be audited.");
    }

    return { unlockPin: result.unlockPin, extensionDays: data.extensionDays };
  });

export const requestRepayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(repaymentInputSchema)
  .handler(async ({ context }): Promise<{ ok: false }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, [
      "super_admin",
      "risk_officer",
      "field_agent",
    ]);
    throw new Error("M-Pesa collection is not connected. No payment was taken.");
  });

export const reconcileRepayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(idSchema)
  .handler(async ({ context }): Promise<{ status: "review" }> => {
    if (context.claims["email_verified"] !== true) {
      throw new Error("Verify your email before changing financing records.");
    }
    await requireActiveRole(context.supabase, context.userId, [
      "super_admin",
      "risk_officer",
      "field_agent",
    ]);
    throw new Error("Daraja verification is not connected. The balance has not changed.");
  });

async function requireActiveRole(
  client: SupabaseClient<Database>,
  userId: string,
  allowedRoles: Array<string>,
): Promise<string> {
  const result = await client
    .from("user_roles")
    .select("role, status")
    .eq("user_id", userId)
    .maybeSingle();
  if (result.error !== null) {
    throw new Error("Workspace access could not be checked.");
  }
  if (result.data === null || result.data.status !== "active") {
    throw new Error("Your workspace access is waiting for an administrator.");
  }
  if (!allowedRoles.includes(result.data.role)) {
    throw new Error("Your workspace role cannot perform this action.");
  }
  return result.data.role;
}
