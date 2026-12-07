import { describe, expect, it } from "vitest";

import {
  enforcementModeFor,
  canManageStaff,
  lockDecision,
  loanPosition,
  matchesVerifiedFirstAdmin,
  offlineTokenPayload,
  paymentCanSettle,
  phoneSchema,
} from "./rules";
import type { Loan, SafetyEvidence } from "./rules";

const loan: Loan = {
  id: "loan-1",
  code: "KP-10001",
  borrower: "Test Borrower",
  phone: "254712345678",
  model: "Android handset",
  currency: "KES",
  total_minor: 3_000_000,
  paid_minor: 500_000,
  installment_minor: 100_000,
  cadence: "weekly",
  started_on: "2026-10-01",
  grace_days: 3,
  status: "active",
  next_due_date: null,
  days_overdue: 0,
};

const completeEvidence: SafetyEvidence = {
  consented: true,
  noticeDelivered: true,
  disputed: false,
  pendingPayment: false,
  emergencyTested: true,
  paymentAccessTested: true,
  enrolled: true,
  heartbeatFresh: true,
};

describe("PAYGo account rules", () => {
  it("calculates KES 25,000 outstanding after KES 5,000 is paid against KES 30,000", () => {
    expect(loanPosition(loan).balance).toBe(2_500_000);
  });

  it("normalizes a Kenyan M-Pesa number to its country code", () => {
    expect(phoneSchema.parse("0712 345 678")).toBe("254712345678");
  });

  it("rejects a phone number outside the supported Kenyan range", () => {
    expect(phoneSchema.safeParse("+15551234567").success).toBe(false);
  });

  it("advances daily installments by one calendar day", () => {
    const dailyLoan = { ...loan, cadence: "daily", paid_minor: 0 };
    expect(loanPosition(dailyLoan, new Date("2026-10-01")).nextDue).toBe("2026-10-02");
  });

  it("settles only an exact live repayment independently confirmed by the provider", () => {
    expect(
      paymentCanSettle(
        { checkout: "checkout-1", amount: 100_000, phone: "254712345678", environment: "live" },
        { checkout: "checkout-1", amount: 100_000, phone: "254712345678", receipt: "ABC1234567", queryCode: 0 },
      ),
    ).toBe(true);
  });

  it("does not settle a repayment when the amount differs", () => {
    expect(
      paymentCanSettle(
        { checkout: "checkout-1", amount: 100_000, phone: "254712345678", environment: "live" },
        { checkout: "checkout-1", amount: 200_000, phone: "254712345678", receipt: "ABC1234567", queryCode: 0 },
      ),
    ).toBe(false);
  });
});

describe("Managed handset policy checks", () => {
  it("never dispatches a live restriction even when all test evidence passes", () => {
    expect(lockDecision({ ...loan, paid_minor: 0, started_on: "2026-04-01" }, completeEvidence, new Date("2026-12-06")).canDispatch).toBe(false);
  });

  it("blocks locking a fully repaid device", () => {
    expect(lockDecision({ ...loan, paid_minor: loan.total_minor }, completeEvidence, new Date("2026-12-06")).blockers).toContain("Loan is fully repaid.");
  });

  it("blocks a device while a repayment is awaiting confirmation", () => {
    expect(lockDecision(loan, { ...completeEvidence, pendingPayment: true }, new Date("2026-12-06")).eligible).toBe(false);
  });

  it("blocks a device while the borrower has an active dispute", () => {
    expect(lockDecision(loan, { ...completeEvidence, disputed: true }, new Date("2026-12-06")).eligible).toBe(false);
  });

  it("blocks a device until emergency access is tested", () => {
    expect(lockDecision(loan, { ...completeEvidence, emergencyTested: false }, new Date("2026-12-06")).eligible).toBe(false);
  });

  it("blocks a device until the payment route is tested", () => {
    expect(lockDecision(loan, { ...completeEvidence, paymentAccessTested: false }, new Date("2026-12-06")).eligible).toBe(false);
  });
});

describe("Offline unlock token format", () => {
  it("matches the handset verifier's empty-IMEI sequence format", () => {
    expect(offlineTokenPayload("device-42", "", 9, 21)).toBe("device-42::9:21");
  });
});

describe("device platform enforcement", () => {
  it("keeps Android on offline lease enforcement", () => {
    expect(enforcementModeFor("android_dpc")).toBe("offline_lease");
  });

  it("keeps iPhone management online through Apple MDM", () => {
    expect(enforcementModeFor("apple_mdm")).toBe("remote_lost_mode");
  });
});

describe("staff access safeguards", () => {
  it("recognizes alvinaojiambo@gmail.com as the first administrator only after email verification", () => {
    expect(matchesVerifiedFirstAdmin("alvinaojiambo@gmail.com", true)).toBe(true);
    expect(matchesVerifiedFirstAdmin("alvinaojiambo@gmail.com", false)).toBe(false);
    expect(matchesVerifiedFirstAdmin("another@example.com", true)).toBe(false);
  });

  it("allows an active administrator to manage another staff account", () => {
    expect(canManageStaff("super_admin", "admin-1", "staff-2")).toBe(true);
  });

  it("does not allow a non-administrator to manage staff", () => {
    expect(canManageStaff("risk_officer", "staff-1", "staff-2")).toBe(false);
  });

  it("does not allow administrators to change their own access", () => {
    expect(canManageStaff("super_admin", "admin-1", "admin-1")).toBe(false);
  });
});