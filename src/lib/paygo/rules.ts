import { addDays, addMonths, differenceInCalendarDays, format, parseISO } from "date-fns";
import { z } from "zod";

import type { Tables } from "@/integrations/supabase/types";

export type Loan = Pick<
  Tables<"loans">,
  | "id"
  | "code"
  | "borrower"
  | "phone"
  | "model"
  | "currency"
  | "total_minor"
  | "paid_minor"
  | "installment_minor"
  | "cadence"
  | "started_on"
  | "grace_days"
  | "status"
  | "next_due_date"
  | "days_overdue"
>;

export type LoanPosition = {
  balance: number;
  nextDue: string;
  overdue: number;
  installmentDue: number;
  status: string;
};

export const phoneSchema = z
  .string()
  .transform((value) => value.replaceAll(/[\s+()-]/gu, ""))
  .transform((value) => (value.startsWith("0") ? `254${value.slice(1)}` : value))
  .pipe(z.string().regex(/^254[17]\d{8}$/u, "Enter a Kenyan mobile number, such as 0712 345 678."));

export function money(minor: number, currency = "KES"): string {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "KES" ? 0 : 2,
  }).format(minor / 100);
}

export function offlineTokenPayload(deviceId: string, imei: string, nextLeaseSeq: number, extensionDays: number): string {
  return `${deviceId}:${imei}:${nextLeaseSeq}:${extensionDays}`;
}

export function loanPosition(loan: Loan, today = new Date()): LoanPosition {
  const balance = Math.max(0, loan.total_minor - loan.paid_minor);
  const covered = Math.floor(loan.paid_minor / loan.installment_minor);
  const start = parseISO(loan.started_on);
  const next =
    loan.cadence === "monthly"
      ? addMonths(start, covered + 1)
      : addDays(start, (covered + 1) * (loan.cadence === "daily" ? 1 : 7));
  const overdue = balance > 0 ? Math.max(0, differenceInCalendarDays(today, next)) : 0;
  const status =
    balance === 0
      ? "paid_off"
      : overdue > loan.grace_days
        ? "overdue"
        : overdue > 0
          ? "grace_warning"
          : "active";

  return {
    balance,
    nextDue: format(next, "yyyy-MM-dd"),
    overdue,
    installmentDue: Math.min(balance, loan.installment_minor),
    status,
  };
}

export type SafetyEvidence = {
  consented: boolean;
  noticeDelivered: boolean;
  disputed: boolean;
  pendingPayment: boolean;
  emergencyTested: boolean;
  paymentAccessTested: boolean;
  enrolled: boolean;
  heartbeatFresh: boolean;
};

export type LockDecision = {
  eligible: boolean;
  blockers: Array<string>;
  mode: "test";
  canDispatch: false;
};

export const enforcementModeByPlatform = {
  android_dpc: "offline_lease",
  apple_mdm: "remote_lost_mode",
} as const;

export type DevicePlatform = keyof typeof enforcementModeByPlatform;
export type EnforcementMode = (typeof enforcementModeByPlatform)[DevicePlatform];

export function enforcementModeFor(platform: DevicePlatform): EnforcementMode {
  return enforcementModeByPlatform[platform];
}

export function canManageStaff(actorRole: string, actorId: string, targetId: string): boolean {
  return actorRole === "super_admin" && actorId !== targetId;
}

export function matchesVerifiedFirstAdmin(email: unknown, emailVerified: unknown): boolean {
  return (
    emailVerified === true &&
    typeof email === "string" &&
    email.trim().toLowerCase() === "alvinaojiambo@gmail.com"
  );
}

export function lockDecision(
  loan: Loan,
  evidence: SafetyEvidence,
  today = new Date(),
): LockDecision {
  const position = loanPosition(loan, today);
  const blockers: Array<string> = [];

  if (position.balance === 0) {
    blockers.push("Loan is fully repaid.");
  }
  if (position.overdue <= loan.grace_days) {
    blockers.push("Grace period has not ended.");
  }
  if (!evidence.consented) {
    blockers.push("Borrower consent is missing.");
  }
  if (!evidence.noticeDelivered) {
    blockers.push("Pre-lock notice is not confirmed.");
  }
  if (evidence.disputed) {
    blockers.push("An active dispute requires review.");
  }
  if (evidence.pendingPayment) {
    blockers.push("A repayment is awaiting confirmation.");
  }
  if (!evidence.emergencyTested) {
    blockers.push("Emergency calling has not been tested.");
  }
  if (!evidence.paymentAccessTested) {
    blockers.push("Payment access has not been tested.");
  }
  if (!evidence.enrolled) {
    blockers.push("Device is not enrolled.");
  }
  if (!evidence.heartbeatFresh) {
    blockers.push("Device has not checked in recently.");
  }

  return {
    eligible: blockers.length === 0,
    blockers,
    mode: "test",
    canDispatch: false,
  };
}

export function paymentCanSettle(
  expected: { checkout: string; amount: number; phone: string; environment: string },
  received: { checkout: string; amount: number; phone: string; receipt: string; queryCode: number },
): boolean {
  return (
    expected.environment === "live" &&
    expected.checkout === received.checkout &&
    expected.amount === received.amount &&
    expected.phone === received.phone &&
    /^[A-Z0-9]{8,20}$/u.test(received.receipt) &&
    received.queryCode === 0
  );
}