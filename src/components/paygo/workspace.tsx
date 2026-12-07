import { useMemo, useState } from "react";
import type { ComponentProps, ReactNode, SyntheticEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CreditCard,
  Download,
  FileCheck2,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { z } from "zod";
import { toast } from "sonner";

import { AuthDialog } from "@/components/paygo/auth-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import {
  createDeviceEnrollment,
  createLoan,
  createOfflineUnlockCode,
  draftReminder,
  loadPortfolio,
  loadStaff,
  requestRepayment,
  reconcileRepayment,
  runDeviceTest,
  saveApplication,
  updateStaffAccess,
} from "@/lib/paygo/operations.functions";
import type { StaffMemberSummary } from "@/lib/paygo/operations.functions";
import { sampleLoans } from "@/lib/paygo/demo";
import { loanPosition, money } from "@/lib/paygo/rules";
import type { Loan } from "@/lib/paygo/rules";
import deviceImage from "@/assets/paygo-device.asset.json";
import testApk from "@/assets/korapay-device-guard-test.apk.asset.json";

type Section = "overview" | "loans" | "devices" | "kyc" | "payments" | "sms" | "governance";
type WorkspaceDialog = "loan" | "application" | "device-test" | "enrollment" | "offline-code" | "payment" | "reminder" | null;
type WorkspaceRoute = "/" | "/loans" | "/devices" | "/kyc" | "/payments" | "/sms" | "/governance";
type NavigationItem = { to: WorkspaceRoute; label: string; icon: LucideIcon; section: Section };
type FormSubmitEvent = SyntheticEvent<HTMLFormElement>;
type DeviceDisplay = {
  id: string;
  loan_id: string;
  model: string;
  state: string;
  enrollment_status: string;
  last_seen: string | null;
  platform: string;
  enforcement_mode: string;
};

const navigation: Array<NavigationItem> = [
  { to: "/", label: "Overview", icon: LayoutDashboard, section: "overview" },
  { to: "/loans", label: "Loans & schedules", icon: CreditCard, section: "loans" },
  { to: "/devices", label: "Device fleet", icon: Smartphone, section: "devices" },
  { to: "/kyc", label: "KYC & risk", icon: FileCheck2, section: "kyc" },
  { to: "/payments", label: "Repayments", icon: ArrowDownLeft, section: "payments" },
  { to: "/sms", label: "Reminders", icon: MessageSquare, section: "sms" },
  { to: "/governance", label: "Audit & access", icon: ShieldCheck, section: "governance" },
];

const titles: Record<Section, string> = {
  overview: "Portfolio overview",
  loans: "Loans & schedules",
  devices: "Device fleet",
  kyc: "KYC & risk",
  payments: "Repayments",
  sms: "Borrower reminders",
  governance: "Audit & access",
};

const descriptions: Record<Section, string> = {
  overview: "A clear view of financed devices, verified repayments, and account health.",
  loans: "Account balances, agreed installments, and the next payment date.",
  devices: "Enrollment status and controlled policy tests for managed handsets.",
  kyc: "Customer applications kept in manual review until an assessment is configured.",
  payments: "Confirmed repayments and payment requests; balances change only after verification.",
  sms: "Borrower reminders saved as drafts until delivery is connected.",
  governance: "Staff access and a record of financing and device-policy actions.",
};

export function Workspace({ section }: { section: Section }): ReactNode {
  const { ready, user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [dialog, setDialog] = useState<WorkspaceDialog>(null);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState<Array<string>>([]);
  const [staffRoleDrafts, setStaffRoleDrafts] = useState<Record<string, StaffRole>>({});
  const [enrollment, setEnrollment] = useState<{ deviceId: string; qrPayload: string; expiresAt: string } | null>(null);
  const [offlineCode, setOfflineCode] = useState<{ unlockPin: string; extensionDays: number } | null>(null);

  const load = useServerFn(loadPortfolio);
  const newLoan = useServerFn(createLoan);
  const application = useServerFn(saveApplication);
  const test = useServerFn(runDeviceTest);
  const reminder = useServerFn(draftReminder);
  const enroll = useServerFn(createDeviceEnrollment);
  const makeOfflineCode = useServerFn(createOfflineUnlockCode);
  const repayment = useServerFn(requestRepayment);
  const reconcile = useServerFn(reconcileRepayment);
  const listStaff = useServerFn(loadStaff);
  const changeStaffAccess = useServerFn(updateStaffAccess);
  const portfolio = useQuery({
    queryKey: ["portfolio", user?.id],
    queryFn: () => load(),
    enabled: ready && user !== null,
    retry: false,
  });
  const staffQuery = useQuery({
    queryKey: ["staff", user?.id],
    queryFn: () => listStaff(),
    enabled:
      ready && user !== null && portfolio.data?.access === "active" && portfolio.data.role === "super_admin",
    retry: false,
  });

  const loans: Array<Loan> =
    user === null
      ? sampleLoans
      : portfolio.data?.access === "active"
        ? portfolio.data.loans
        : [];
  const visibleLoans = useMemo(
    () => loans.filter((loan) => `${loan.borrower} ${loan.code} ${loan.model}`.toLowerCase().includes(search.toLowerCase())),
    [loans, search],
  );
  const devices: Array<DeviceDisplay> =
    user === null
      ? sampleLoans.map((loan) => ({
          id: loan.id,
          loan_id: loan.id,
          model: loan.model,
          state: loan.status === "paid_off" ? "unlocked" : "unverified",
          enrollment_status: "not_enrolled",
          last_seen: null,
          platform: "android_dpc",
          enforcement_mode: "offline_lease",
        }))
      : portfolio.data?.access === "active"
        ? portfolio.data.devices
        : [];
  const outstanding = loans.reduce((total, loan) => total + loanPosition(loan).balance, 0);
  const repaid = loans.reduce((total, loan) => total + loan.paid_minor, 0);
  const overdue = loans.filter((loan) => loanPosition(loan).status === "overdue");
  const activeAccess = portfolio.data?.access === "active";
  const staffRole = portfolio.data?.role ?? null;
  const isManager = staffRole === "super_admin" || staffRole === "risk_officer";

  function begin(action: WorkspaceDialog): void {
    if (user === null) {
      setAuthOpen(true);
      return;
    }
    if (!activeAccess) {
      toast.error("Your workspace access is waiting for an administrator.");
      return;
    }
    setTestResult([]);
    setEnrollment(null);
    setOfflineCode(null);
    setDialog(action);
  }

  async function completeAction<Result>(operation: () => Promise<Result>, successMessage: string): Promise<void> {
    setBusy(true);
    try {
      await operation();
      toast.success(successMessage);
      await queryClient.invalidateQueries({ queryKey: ["portfolio", user?.id] });
      setDialog(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to complete this action.");
    } finally {
      setBusy(false);
    }
  }

  function saveStaffAccessFor(member: StaffMemberSummary, role: StaffRole, status: "active" | "suspended"): void {
    void completeAction(async () => {
      const result = await changeStaffAccess({ data: { userId: member.userId, role, status } });
      await staffQuery.refetch();
      return result;
    }, "Staff access updated.");
  }

  async function prepareEnrollment(deviceId: string): Promise<void> {
    setSelectedDeviceId(deviceId);
    setBusy(true);
    try {
      const result = await enroll({ data: { id: deviceId } });
      setEnrollment(result);
      setDialog("enrollment");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Enrollment code could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function prepareOfflineCode(deviceId: string, extensionDays: number): Promise<void> {
    setBusy(true);
    try {
      const result = await makeOfflineCode({ data: { deviceId, extensionDays } });
      setOfflineCode(result);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Offline code could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut(): Promise<void> {
    await queryClient.cancelQueries();
    queryClient.clear();
    const result = await supabase.auth.signOut();
    if (result.error !== null) {
      toast.error("Sign-out could not be completed.");
    }
    await navigate({ to: "/", replace: true });
  }

  function exportLoans(): void {
    const csv = [
      "Loan,Borrower,Device,Total KES,Paid KES,Balance KES,Next due,Status",
      ...visibleLoans.map((loan) => {
        const position = loanPosition(loan);
        return [
          loan.code,
          loan.borrower,
          loan.model,
          loan.total_minor / 100,
          loan.paid_minor / 100,
          position.balance / 100,
          position.nextDue,
          position.status,
        ]
          .map((value) => `"${String(value).replaceAll('"', '""')}"`)
          .join(",");
      }),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = user === null ? "korapay-sample-loans.csv" : "korapay-loans.csv";
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const loanTable = (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Borrower / account</th>
            <th>Handset</th>
            <th>Balance</th>
            <th>Next installment</th>
            <th>Status</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {visibleLoans.map((loan) => {
            const position = loanPosition(loan);
            return (
              <tr key={loan.id}>
                <td>
                  <div className="borrower-cell">
                    <span className="initials">{initials(loan.borrower)}</span>
                    <span><strong>{loan.borrower}</strong><small>{loan.code}</small></span>
                  </div>
                </td>
                <td><strong className="table-regular">{loan.model}</strong><small>{loan.cadence} plan</small></td>
                <td><strong>{money(position.balance, loan.currency)}</strong><small>{money(loan.paid_minor, loan.currency)} repaid</small></td>
                <td><strong className="table-regular">{position.balance > 0 ? money(position.installmentDue, loan.currency) : "Completed"}</strong><small>{position.balance > 0 ? position.nextDue : "No balance due"}</small></td>
                <td><StatusPill value={position.status} /></td>
                <td><Button variant="ghost" size="icon" aria-label={`View ${loan.code}`} onClick={() => { setSelectedLoan(loan); begin("payment"); }}><ChevronRight /></Button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {visibleLoans.length === 0 && <EmptyState icon={CreditCard} title="No loans yet" copy={search.length > 0 ? "No accounts match your search." : "Financing accounts will appear here."} action={user === null ? "Sign in to add a loan" : "Create a loan"} onAction={() => { begin("loan"); }} />}
    </div>
  );

  if (!ready) {
    return <div className="workspace-loading"><LoaderCircle className="animate-spin" />Loading workspace</div>;
  }

  const portfolioLoading = user !== null && portfolio.isPending;
  const accessPending = user !== null && portfolio.data?.access === "pending";

  return (
    <div className="paygo-shell">
      {mobileMenuOpen && <Button type="button" variant="ghost" className="sidebar-backdrop" aria-label="Close navigation" onClick={() => { setMobileMenuOpen(false); }} />}
      <aside className={`paygo-sidebar ${mobileMenuOpen ? "sidebar-open" : ""}`}>
        <Link to="/" className="brand-lockup" onClick={() => { setMobileMenuOpen(false); }}>
          <span className="brand-symbol"><Activity /></span>
          <span>KoraPay</span><i />
        </Link>
        <div className="workspace-switch">
          <span className="workspace-avatar">K</span>
          <span><strong>Kenya operations</strong><small>Device financing</small></span>
          <ChevronDown size={15} />
        </div>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="workspace-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = section === item.section;
            return (
              <Button asChild key={item.to} variant="ghost" className={`nav-item ${active ? "nav-active" : ""}`}>
                <Link to={item.to} onClick={() => { setMobileMenuOpen(false); }}><Icon />{item.label}</Link>
              </Button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="safety-note">
            <ShieldCheck />
            <strong>Controlled rollout</strong>
            <p>Dashboard lock actions are test-only. Offline leases run only on enrolled managed phones.</p>
            <Link to="/devices">Review device checks <ArrowUpRight size={13} /></Link>
          </div>
          <Button variant="ghost" className="nav-item account-button" onClick={() => { setAuthOpen(true); }}><CircleHelp />Account & sign-in</Button>
          <div className="profile-row">
            <span className="profile-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? "K"}</span>
            <span className="profile-copy"><strong>{user?.email ?? "Sample workspace"}</strong><small>{user === null ? "Sample portfolio" : activeAccess ? staffRole?.replaceAll("_", " ") : "Access pending"}</small></span>
            {user === null
              ? <Button variant="ghost" size="icon" aria-label="Sign in" onClick={() => { setAuthOpen(true); }}><ChevronRight /></Button>
              : <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => { void signOut(); }}><LogOut /></Button>}
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <Button variant="ghost" size="icon" className="mobile-toggle" aria-label="Open menu" onClick={() => { setMobileMenuOpen(true); }}><Menu /></Button>
            <span>Workspace</span><ChevronRight size={14} /><strong>{titles[section]}</strong>
          </div>
          <div className="top-actions">
            <span className="country"><i>KE</i> Kenya <ChevronDown size={12} /></span>
            <span className="top-divider" />
            <Button variant="ghost" size="icon" title="View repayment alerts" asChild><Link to="/payments"><Bell /></Link></Button>
            <span className="top-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? "K"}</span>
          </div>
        </header>

        <main className="workspace-main">
          <div className="page-heading">
            <div>
              <div className="eyebrow">KENYA · PAY-AS-YOU-GO</div>
              <h1>{titles[section]}</h1>
              <p>{descriptions[section]}</p>
            </div>
            <div className="heading-actions">
              <Button variant="outline" onClick={exportLoans}><Download />Export</Button>
              <Button onClick={() => { begin(section === "kyc" ? "application" : "loan"); }}><Plus />{section === "kyc" ? "New application" : "New loan"}</Button>
            </div>
          </div>

          {user === null && ready && <div className="sample-banner"><span><i />Sample portfolio · not customer records</span><Button variant="link" onClick={() => { setAuthOpen(true); }}>Open your workspace <ArrowUpRight /></Button></div>}
          {portfolioLoading && <div className="workspace-notice"><LoaderCircle className="animate-spin" />Loading private portfolio</div>}
          {accessPending && <div className="access-pending"><ShieldCheck /><div><strong>Administrator approval required</strong><p>Your sign-in worked, but workspace data stays private until an administrator assigns your access.</p></div></div>}
          {portfolio.isError && <div className="error-banner">Portfolio records could not be loaded.<Button variant="link" onClick={() => void portfolio.refetch()}>Retry</Button></div>}

          {!portfolioLoading && !accessPending && (section === "overview" && <OverviewSection loans={loans} devices={devices.length} outstanding={outstanding} repaid={repaid} overdue={overdue.length} onOpenLoans={() => { void navigate({ to: "/loans" }); }} onOpenDevices={() => { void navigate({ to: "/devices" }); }} />)}
          {!portfolioLoading && !accessPending && (section === "loans" && <LoansSection search={search} setSearch={setSearch} table={loanTable} />)}
          {!portfolioLoading && !accessPending && (section === "devices" && <DevicesSection devices={devices} loans={loans} isManager={isManager} busy={busy} onTest={(id, loan) => { setSelectedDeviceId(id); setSelectedLoan(loan ?? null); begin("device-test"); }} onEnroll={(id) => { void prepareEnrollment(id); }} onOfflineCode={(id) => { setSelectedDeviceId(id); setDialog("offline-code"); setOfflineCode(null); }} />)}
          {!portfolioLoading && !accessPending && (section === "kyc" && <KycSection applications={user === null ? [] : portfolio.data?.applications ?? []} onNew={() => { begin("application"); }} />)}
          {!portfolioLoading && !accessPending && (section === "payments" && <PaymentsSection requests={user === null ? [] : portfolio.data?.requests ?? []} payments={user === null ? [] : portfolio.data?.payments ?? []} loans={loans} ready={portfolio.data?.paymentsReady === true} busy={busy} onRequest={() => { begin("payment"); }} onReconcile={(id) => { void completeAction(() => reconcile({ data: { id } }), "Status checked; balance remains unchanged until verified"); }} />)}
          {!portfolioLoading && !accessPending && (section === "sms" && <SmsSection reminders={user === null ? [] : portfolio.data?.reminders ?? []} loans={loans} onDraft={(loan) => { setSelectedLoan(loan); begin("reminder"); }} />)}
          {!portfolioLoading && !accessPending && (section === "governance" && <GovernanceSection
            audit={user === null ? [] : portfolio.data?.audit ?? []}
            role={staffRole}
            busy={busy}
            staff={staffQuery.data ?? []}
            staffLoading={staffQuery.isPending}
            staffError={staffQuery.isError}
            currentUserId={user?.id ?? null}
            roleDrafts={staffRoleDrafts}
            onRoleDraft={(userId, role) => { setStaffRoleDrafts((drafts) => ({ ...drafts, [userId]: role })); }}
            onSaveAccess={saveStaffAccessFor}
          />)}

          <footer className="page-footer"><span><i />Kenya operations · KES</span><span>KoraPay · Responsible device financing</span></footer>
        </main>
      </div>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
      <OperationDialog
        open={dialog !== null}
        dialog={dialog}
        busy={busy}
        selectedLoan={selectedLoan}
        selectedDeviceId={selectedDeviceId}
        testResult={testResult}
        enrollment={enrollment}
        offlineCode={offlineCode}
        onOpenChange={(open) => {
          if (open) {
            return;
          }
          setDialog(null);
        }}
        onLoan={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const cadence = parseCadence(readFormText(form, "cadence"));
          if (cadence === null) {
            toast.error("Choose a valid repayment schedule.");
            return;
          }
          void completeAction(() => newLoan({ data: {
            borrower: readFormText(form, "borrower"),
            phone: readFormText(form, "phone"),
            model: readFormText(form, "model"),
            total: readFormNumber(form, "total"),
            installment: readFormNumber(form, "installment"),
            cadence,
            started_on: readFormText(form, "started_on"),
            grace_days: readFormNumber(form, "grace_days"),
          } }), "Loan and device record created; no repayment or enrollment assumed.");
        }}
        onApplication={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void completeAction(() => application({ data: {
            applicant: readFormText(form, "applicant"),
            phone: readFormText(form, "phone"),
            model: readFormText(form, "model"),
            region: readFormText(form, "region"),
            amount: readFormNumber(form, "amount"),
            notes: readFormText(form, "notes"),
          } }), "Application saved for manual review.");
        }}
        onDeviceTest={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void completeAction(async () => {
            const result = await test({ data: {
              id: selectedDeviceId,
              action: "LOCK",
              reason: readFormText(form, "reason"),
              consented: form.has("consented"),
              noticeDelivered: form.has("noticeDelivered"),
              disputed: form.has("disputed"),
              emergencyTested: form.has("emergencyTested"),
              paymentAccessTested: form.has("paymentAccessTested"),
            } });
            setTestResult([`Result: ${result.result.replaceAll("_", " ")}`, ...result.blockers, "No handset command was sent."]);
          }, "Policy test saved; no handset command was sent.");
        }}
        onOfflineCode={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void prepareOfflineCode(selectedDeviceId, readFormNumber(form, "extensionDays"));
        }}
        onReminder={(event) => {
          event.preventDefault();
          if (selectedLoan === null) {
            return;
          }
          void completeAction(() => reminder({ data: { id: selectedLoan.id } }), "Reminder saved as a draft, not sent.");
        }}
        onPayment={(event) => {
          event.preventDefault();
          if (selectedLoan === null) {
            return;
          }
          const form = new FormData(event.currentTarget);
          void completeAction(() => repayment({ data: {
            loanId: selectedLoan.id,
            amount: readFormNumber(form, "amount"),
            phone: readFormText(form, "phone"),
          } }), "Payment requested.");
        }}
      />
    </div>
  );
}

function OverviewSection({ loans, devices, outstanding, repaid, overdue, onOpenLoans, onOpenDevices }: {
  loans: Array<Loan>;
  devices: number;
  outstanding: number;
  repaid: number;
  overdue: number;
  onOpenLoans: () => void;
  onOpenDevices: () => void;
}): ReactNode {
  return (
    <>
      <section className="metrics" aria-label="Portfolio summary">
        <Metric label="Outstanding portfolio" value={money(outstanding)} icon={CreditCard} note={`${loans.filter((loan) => loanPosition(loan).balance > 0).length} accounts with a balance`} />
        <Metric label="Total repaid" value={money(repaid)} icon={ArrowDownLeft} note="Confirmed ledger only" positive />
        <Metric label="Registered devices" value={String(devices)} icon={Smartphone} note="Live lock commands disabled" />
        <Metric label="Past grace period" value={String(overdue)} icon={Activity} note="Review before any restriction" caution />
      </section>
      <div className="overview-layout">
        <section className="portfolio-chart">
          <div className="section-title"><div><h2>Portfolio composition</h2><p>Financed total by account</p></div><span className="chart-legend"><i />Repaid <i />Outstanding</span></div>
          <div className="chart-area">
            <div className="chart-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0</span></div>
            <div className="chart-bars">
              {loans.slice(0, 6).map((loan) => {
                const paidPercent = loan.total_minor > 0 ? (loan.paid_minor / loan.total_minor) * 100 : 0;
                const balancePercent = Math.max(0, 100 - paidPercent);
                return (
                  <div className="bar-column" key={loan.id}>
                    <div className="bar-track" aria-label={`${Math.round(paidPercent)} percent repaid`}>
                      <div className="bar-paid" style={{ height: `${paidPercent}%` }} />
                      <div className="bar-due" style={{ height: `${balancePercent}%` }} />
                    </div>
                    <small>{loan.borrower.split(" ")[0]}</small>
                  </div>
                );
              })}
              {loans.length === 0 && <p className="chart-empty">No financing accounts yet</p>}
            </div>
          </div>
          <div className="chart-footer"><span><i />Balances change only after verified payment</span><Link to="/payments">View repayments <ArrowUpRight size={14} /></Link></div>
        </section>
        <section className="fleet-summary">
          <div className="section-title"><h2>Managed handset rollout</h2><Smartphone size={18} /></div>
          <div className="fleet-visual"><img src={deviceImage.url} alt="Android handset for PAYGo device financing" /></div>
          <div className="fleet-state"><span><i />Protected rollout</span><strong>Test mode</strong></div>
          <div className="fleet-facts"><span>Registered devices<strong>{devices}</strong></span><span>Offline lease checks<strong>On device</strong></span><span>Remote restrictions<strong>Disabled</strong></span></div>
          <Button variant="outline" onClick={onOpenDevices}>Review device fleet <ArrowUpRight /></Button>
        </section>
      </div>
      <section className="loan-section">
        <div className="section-title"><div><h2>Loan accounts <span className="count">{loans.length}</span></h2><p>Balances and upcoming installments</p></div><Button variant="link" onClick={onOpenLoans}>View all accounts <ArrowUpRight /></Button></div>
        <LoanSummaryTable loans={loans} />
      </section>
    </>
  );
}

function LoansSection({ search, setSearch, table }: { search: string; setSearch: (value: string) => void; table: ReactNode }): ReactNode {
  return (
    <>
      <div className="toolbar"><div className="search-field"><Search /><Input aria-label="Search loans" placeholder="Search borrower, account, or device" value={search} onChange={(event) => { setSearch(event.target.value); }} /></div><span>Balances shown in KES</span></div>
      {table}
    </>
  );
}

function DevicesSection({ devices, loans, isManager, busy, onTest, onEnroll, onOfflineCode }: {
  devices: Array<DeviceDisplay>;
  loans: Array<Loan>;
  isManager: boolean;
  busy: boolean;
  onTest: (deviceId: string, loan: Loan | undefined) => void;
  onEnroll: (deviceId: string) => void;
  onOfflineCode: (deviceId: string) => void;
}): ReactNode {
  return (
    <>
      <div className="safety-banner"><ShieldCheck /><div><strong>Android leases run on compatible, company-managed handsets</strong><p>Dashboard restrictions stay test-only. Emergency calling and payment access remain available. Firmware protection depends on manufacturer enrollment; iPhone MDM also needs Apple Business Manager, an MDM provider, and internet access.</p></div><StatusPill value="test_only" /></div>
      <div className="section-title"><h2>Registered fleet</h2><span>{devices.length} devices</span></div>
      <div className="table-scroll"><table><thead><tr><th>Handset</th><th>Platform</th><th>Borrower</th><th>Enrollment</th><th>Reported state</th><th>Mode</th><th /></tr></thead><tbody>
        {devices.map((device) => {
          const loan = loans.find((item) => item.id === device.loan_id);
          return (
            <tr key={device.id}>
              <td><Smartphone size={16} /><strong className="inline-value">{device.model}</strong></td>
              <td>{device.platform === "apple_mdm" ? "Apple MDM" : "Android DPC"}</td>
              <td>{loan?.borrower ?? "—"}</td>
              <td><StatusPill value={device.enrollment_status} /></td>
              <td><StatusPill value={device.state} /></td>
              <td>{device.enforcement_mode === "remote_lost_mode" ? "Connected MDM" : "Offline lease"} · Test only</td>
              <td className="table-actions">
                <Button variant="outline" size="sm" disabled={busy} onClick={() => { onTest(device.id, loan); }}><ShieldCheck />Test policy</Button>
                {isManager && <Button variant="ghost" size="icon" aria-label={`Create enrollment QR for ${device.model}`} title="Create enrollment QR" disabled={busy} onClick={() => { onEnroll(device.id); }}><Download /></Button>}
                {isManager && device.enrollment_status === "enrolled" && <Button variant="ghost" size="icon" aria-label={`Create offline code for ${device.model}`} title="Create offline unlock code" onClick={() => { onOfflineCode(device.id); }}><Check /></Button>}
              </td>
            </tr>
          );
        })}
      </tbody></table>{devices.length === 0 && <EmptyState icon={Smartphone} title="No devices registered" copy="Create a financing account before adding its managed handset." action="Add a loan" />}</div>
      <section className="readiness"><div className="section-title"><h2>Release checks</h2><Button asChild size="sm" variant="outline"><a href={testApk.url} download="korapay-device-guard-test.apk">Download test APK <Download /></a></Button></div>{[
        "Test-signed APK built",
        "Factory-reset enrollment on a dedicated test handset",
        "Emergency calling and payment access verified",
        "Offline lease expiry and recovery tested",
        "Command authentication, expiry, replay, and acknowledgements checked",
        "Local legal and consumer-protection review completed",
      ].map((check) => <div key={check}><span className="check-empty" />{check}<span>Not yet verified</span></div>)}</section>
    </>
  );
}

function KycSection({ applications, onNew }: { applications: Array<{ id: string; applicant: string; model: string; requested_minor: number; kyc_status: string; notes: string; currency: string }>; onNew: () => void }): ReactNode {
  return (
    <>
      <div className="safety-banner"><FileCheck2 /><div><strong>Manual review required</strong><p>Risk assessments do not approve or decline financing. Identity and affordability checks stay with staff.</p></div></div>
      <div className="table-scroll"><table><thead><tr><th>Applicant</th><th>Device</th><th>Requested financing</th><th>Review</th><th>Notes</th></tr></thead><tbody>
        {applications.map((item) => <tr key={item.id}><td>{item.applicant}</td><td>{item.model}</td><td>{money(item.requested_minor, item.currency)}</td><td><StatusPill value={item.kyc_status} /></td><td>{item.notes || "Awaiting manual review"}</td></tr>)}
      </tbody></table>{applications.length === 0 && <EmptyState icon={FileCheck2} title="No applications yet" copy="Customer applications will appear here for staff review." action="New application" onAction={onNew} />}</div>
    </>
  );
}

function PaymentsSection({ requests, payments, loans, ready, busy, onRequest, onReconcile }: {
  requests: Array<{ id: string; loan_id: string; amount_minor: number; phone: string; status: string; receipt: string | null; environment: string }>;
  payments: Array<{ id: string; loan_id: string; amount_minor: number; receipt: string; confirmed_at: string }>;
  loans: Array<Loan>;
  ready: boolean;
  busy: boolean;
  onRequest: () => void;
  onReconcile: (id: string) => void;
}): ReactNode {
  return (
    <>
      <div className="payment-callout"><span className="mpesa-mark">M</span><div><h2>M-Pesa repayments</h2><p>{ready ? "Connection is available; live settlement is still approval-gated." : "Provider connection required. No payment will be taken."}</p></div><StatusPill value={ready ? "review_only" : "not_connected"} /><Button disabled={!ready || busy} onClick={onRequest}>Request repayment <ArrowUpRight /></Button></div>
      <section className="metrics three"><Metric label="Outstanding balance" value={money(loans.reduce((sum, loan) => sum + loanPosition(loan).balance, 0))} icon={CreditCard} note="Financed total less verified repayments" /><Metric label="Confirmed repayments" value={money(payments.reduce((sum, payment) => sum + payment.amount_minor, 0))} icon={Check} note="Only confirmed ledger entries" positive /><Metric label="Awaiting review" value={String(requests.filter((request) => ["created", "pending", "review"].includes(request.status)).length)} icon={Activity} note="Does not reduce the balance" caution /></section>
      <div className="section-title"><h2>Repayment requests</h2></div>
      <div className="table-scroll"><table><thead><tr><th>Account</th><th>Amount</th><th>Phone</th><th>Confirmation</th><th>Receipt</th><th /></tr></thead><tbody>
        {requests.map((request) => <tr key={request.id}><td>{loans.find((loan) => loan.id === request.loan_id)?.code ?? "—"}</td><td><strong>{money(request.amount_minor)}</strong></td><td>****{request.phone.slice(-4)}</td><td><StatusPill value={request.status} /><small>{request.environment === "live" ? "Live" : "Test"}</small></td><td>{request.receipt ?? "Not confirmed"}</td><td>{["pending", "review"].includes(request.status) && <Button variant="outline" size="sm" onClick={() => { onReconcile(request.id); }}>Check status</Button>}</td></tr>)}
      </tbody></table>{requests.length === 0 && <EmptyState icon={ArrowDownLeft} title="No repayment requests" copy="A payment request will appear here after the payment connection is configured." />}</div>
      <div className="section-title"><h2>Confirmed ledger</h2></div>
      {payments.length > 0
        ? <div className="table-scroll"><table><thead><tr><th>Receipt</th><th>Loan</th><th>Amount</th><th>Confirmed</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td>{payment.receipt}</td><td>{loans.find((loan) => loan.id === payment.loan_id)?.code ?? "—"}</td><td>{money(payment.amount_minor)}</td><td>{new Date(payment.confirmed_at).toLocaleString("en-KE")}</td></tr>)}</tbody></table></div>
        : <p className="quiet-copy">No confirmed repayments yet.</p>}
    </>
  );
}

function SmsSection({ reminders, loans, onDraft }: { reminders: Array<{ id: string; loan_id: string; body: string; status: string }>; loans: Array<Loan>; onDraft: (loan: Loan) => void }): ReactNode {
  return (
    <>
      <div className="safety-banner"><MessageSquare /><div><strong>SMS delivery is not connected</strong><p>Reminders are saved as drafts; delivery is never reported without provider confirmation.</p></div></div>
      <div className="section-title"><h2>Draft a borrower reminder</h2></div>
      <div className="table-scroll"><table><thead><tr><th>Borrower</th><th>Account</th><th>Next due</th><th /></tr></thead><tbody>
        {loans.filter((loan) => loanPosition(loan).balance > 0).map((loan) => <tr key={loan.id}><td>{loan.borrower}</td><td>{loan.code}</td><td>{loanPosition(loan).nextDue}</td><td><Button variant="outline" size="sm" onClick={() => { onDraft(loan); }}>Create draft</Button></td></tr>)}
      </tbody></table>{loans.length === 0 && <EmptyState icon={MessageSquare} title="No accounts to remind" copy="Borrower reminders will be available when accounts are added." />}</div>
      <div className="section-title"><h2>Reminder history</h2></div>
      {reminders.map((item) => <div className="reminder-row" key={item.id}><p>{item.body}</p><StatusPill value={item.status} /></div>)}
      {reminders.length === 0 && <p className="quiet-copy">No reminders drafted.</p>}
    </>
  );
}

function GovernanceSection({ audit, role, busy, staff, staffLoading, staffError, currentUserId, roleDrafts, onRoleDraft, onSaveAccess }: {
  audit: Array<{ id: string; action: string; summary: string; created_at: string }>;
  role: string | null;
  busy: boolean;
  staff: Array<StaffMemberSummary>;
  staffLoading: boolean;
  staffError: boolean;
  currentUserId: string | null;
  roleDrafts: Record<string, StaffRole>;
  onRoleDraft: (userId: string, role: StaffRole) => void;
  onSaveAccess: (member: StaffMemberSummary, role: StaffRole, status: "active" | "suspended") => void;
}): ReactNode {
  return (
    <>
      <div className="safety-banner"><ShieldCheck /><div><strong>Private workspace · staff access is server-checked</strong><p>New accounts remain pending until an administrator assigns a role. Audit history cannot be changed from the browser.</p></div></div>
      <section className="role-summary"><span>Current access role</span><strong>{role?.replaceAll("_", " ") ?? "Sample view"}</strong><span>Loan and device records are visible only to authorized staff.</span></section>
      {role === "super_admin" && <section className="staff-access">
        <div className="section-title"><div><h2>Staff access</h2><p>Only verified staff emails can be activated.</p></div><span>{staff.length} accounts</span></div>
        {staffLoading && <div className="workspace-notice"><LoaderCircle className="animate-spin" />Loading staff access</div>}
        {staffError && <div className="error-banner">Staff access could not be loaded. Refresh and try again.</div>}
        {!staffLoading && !staffError && staff.length === 0 && <p className="quiet-copy">No staff accounts yet.</p>}
        {!staffLoading && !staffError && staff.length > 0 && <div className="table-scroll"><table><thead><tr><th>Staff account</th><th>Role</th><th>Access</th><th /></tr></thead><tbody>
          {staff.map((member) => {
            const selectedRole = roleDrafts[member.userId] ?? (isStaffRole(member.role) ? member.role : "auditor");
            const isSelf = member.userId === currentUserId;
            const canEdit = !isSelf && member.emailVerified;
            return <tr key={member.userId}>
              <td><strong>{member.email ?? "Email unavailable"}</strong><small>{member.emailVerified ? "Email verified" : "Email not verified"}</small></td>
              <td><Select value={selectedRole} onValueChange={(value) => { if (isStaffRole(value)) onRoleDraft(member.userId, value); }} disabled={!canEdit || busy}>
                <SelectTrigger aria-label={`Role for ${member.email ?? "staff member"}`} className="staff-role-select"><SelectValue /></SelectTrigger>
                <SelectContent>{staffRoleOptions.map((option) => <SelectItem key={option} value={option}>{option.replaceAll("_", " ")}</SelectItem>)}</SelectContent>
              </Select></td>
              <td><StatusPill value={member.status} /></td>
              <td className="staff-controls">
                <Button variant="outline" size="sm" disabled={!canEdit || busy || member.status === "pending" || selectedRole === member.role} onClick={() => { onSaveAccess(member, selectedRole, member.status === "suspended" ? "suspended" : "active"); }}>Save role</Button>
                <Button variant={member.status === "active" ? "ghost" : "outline"} size="sm" disabled={!canEdit || busy || (member.status === "active" && selectedRole !== member.role)} onClick={() => { onSaveAccess(member, selectedRole, member.status === "active" ? "suspended" : "active"); }}>
                  {member.status === "active" ? "Suspend" : member.status === "pending" ? "Activate" : "Restore"}
                </Button>
              </td>
            </tr>;
          })}
        </tbody></table></div>}
      </section>}
      <div className="section-title"><h2>Audit trail</h2><span>Financial confirmations are append-only</span></div>
      <div className="table-scroll"><table><thead><tr><th>Event</th><th>Details</th><th>Recorded</th></tr></thead><tbody>
        {audit.map((item) => <tr key={item.id}><td><strong>{item.action.replaceAll("_", " ")}</strong></td><td>{item.summary}</td><td>{new Date(item.created_at).toLocaleString("en-KE")}</td></tr>)}
      </tbody></table>{audit.length === 0 && <EmptyState icon={ShieldCheck} title="No recorded events" copy="Financial and device events will appear here." />}</div>
    </>
  );
}

function LoanSummaryTable({ loans }: { loans: Array<Loan> }): ReactNode {
  return (
    <div className="table-scroll"><table><thead><tr><th>Borrower / account</th><th>Handset</th><th>Balance</th><th>Next due</th><th>Status</th></tr></thead><tbody>
      {loans.slice(0, 5).map((loan) => {
        const position = loanPosition(loan);
        return <tr key={loan.id}><td><div className="borrower-cell"><span className="initials">{initials(loan.borrower)}</span><span><strong>{loan.borrower}</strong><small>{loan.code}</small></span></div></td><td>{loan.model}</td><td><strong>{money(position.balance, loan.currency)}</strong></td><td>{position.nextDue}</td><td><StatusPill value={position.status} /></td></tr>;
      })}
    </tbody></table>{loans.length === 0 && <EmptyState icon={CreditCard} title="No loans yet" copy="Create a financing account to begin." />}</div>
  );
}

function OperationDialog({ open, dialog, busy, selectedLoan, selectedDeviceId, testResult, enrollment, offlineCode, onOpenChange, onLoan, onApplication, onDeviceTest, onOfflineCode, onReminder, onPayment }: {
  open: boolean;
  dialog: WorkspaceDialog;
  busy: boolean;
  selectedLoan: Loan | null;
  selectedDeviceId: string;
  testResult: Array<string>;
  enrollment: { deviceId: string; qrPayload: string; expiresAt: string } | null;
  offlineCode: { unlockPin: string; extensionDays: number } | null;
  onOpenChange: (open: boolean) => void;
  onLoan: (event: FormSubmitEvent) => void;
  onApplication: (event: FormSubmitEvent) => void;
  onDeviceTest: (event: FormSubmitEvent) => void;
  onOfflineCode: (event: FormSubmitEvent) => void;
  onReminder: (event: FormSubmitEvent) => void;
  onPayment: (event: FormSubmitEvent) => void;
}): ReactNode {
  const titlesByDialog: Record<Exclude<WorkspaceDialog, null>, string> = {
    loan: "Create financing account",
    application: "New customer application",
    "device-test": "Device policy test",
    enrollment: "Android test enrollment",
    "offline-code": "Offline unlock code",
    payment: "Request M-Pesa repayment",
    reminder: "Draft borrower reminder",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="paygo-dialog">
        <DialogHeader><DialogTitle>{dialog === null ? "Workspace action" : titlesByDialog[dialog]}</DialogTitle></DialogHeader>
        {dialog === "loan" && <form className="operation-form" onSubmit={onLoan}>
          <Field label="Borrower name" name="borrower" required />
          <Field label="Kenyan mobile number" name="phone" placeholder="0712 345 678" required />
          <Field label="Device model" name="model" required />
          <div className="form-grid"><Field label="Total financed (KES)" name="total" type="number" min="1" required /><Field label="Installment (KES)" name="installment" type="number" min="1" required /></div>
          <div className="form-grid"><label className="field-label">Schedule<select name="cadence" defaultValue="weekly"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><Field label="Grace period (days)" name="grace_days" type="number" min="0" max="30" defaultValue="3" /></div>
          <Field label="Financing start date" name="started_on" type="date" required />
          <p className="quiet-copy">A saved account does not record a payment or enroll a handset.</p>
          <Button type="submit" disabled={busy}><Plus />Create account</Button>
        </form>}
        {dialog === "application" && <form className="operation-form" onSubmit={onApplication}>
          <Field label="Applicant name" name="applicant" required />
          <Field label="Kenyan mobile number" name="phone" required />
          <Field label="Requested device" name="model" required />
          <div className="form-grid"><Field label="Region" name="region" defaultValue="Kenya" required /><Field label="Requested financing (KES)" name="amount" type="number" min="1" required /></div>
          <Field label="Review notes" name="notes" />
          <Button type="submit" disabled={busy}><Plus />Save for manual review</Button>
        </form>}
        {dialog === "device-test" && <form className="operation-form" onSubmit={onDeviceTest}>
          <p><strong>{selectedLoan?.model ?? "Managed handset"}</strong> · {selectedLoan?.borrower ?? selectedDeviceId}</p>
          <Field label="Reason for test" name="reason" minLength={8} required />
          <CheckboxField name="consented" label="Borrower consent recorded" />
          <CheckboxField name="noticeDelivered" label="Pre-lock notice delivery confirmed" />
          <CheckboxField name="emergencyTested" label="Emergency calling tested" />
          <CheckboxField name="paymentAccessTested" label="Payment access tested" />
          <CheckboxField name="disputed" label="Active borrower dispute" />
          <p className="quiet-copy">These are review inputs only. They never send a command to a handset.</p>
          <Button type="submit" disabled={busy}><ShieldCheck />Evaluate policy</Button>
          {testResult.length > 0 && <div className="test-result" role="status">{testResult.map((line) => <p key={line}>{line}</p>)}</div>}
        </form>}
        {dialog === "enrollment" && <div className="enrollment-content">
          {enrollment === null
            ? <p className="quiet-copy">Create a fresh one-time enrollment code from the device list.</p>
            : <><p className="quiet-copy">This code expires {new Date(enrollment.expiresAt).toLocaleString("en-KE")} and can be used once.</p><div className="qr-frame"><QRCodeSVG value={enrollment.qrPayload} size={250} level="M" /></div><p className="quiet-copy">Device {enrollment.deviceId}. Use only on a dedicated, factory-reset test handset.</p></>}
        </div>}
        {dialog === "offline-code" && <form className="operation-form" onSubmit={onOfflineCode}>
          <p className="quiet-copy">This short-lived code extends the local lease and works without network access. Create it only for an enrolled test device.</p>
          <Field label="Extension (days)" name="extensionDays" type="number" min="1" max="90" defaultValue="7" required />
          <Button type="submit" disabled={busy}><ShieldCheck />Create offline code</Button>
          {offlineCode !== null && <div className="offline-code" role="status"><span>Show this code to the test device</span><strong>{offlineCode.unlockPin}</strong><small>{offlineCode.extensionDays}-day extension · single-use sequence</small></div>}
        </form>}
        {dialog === "payment" && <form className="operation-form" onSubmit={onPayment}>
          <p className="quiet-copy">M-Pesa collection is not connected. No payment can be requested or recorded yet.</p>
          {selectedLoan !== null && <div className="balance-summary"><span>Outstanding balance<strong>{money(loanPosition(selectedLoan).balance, selectedLoan.currency)}</strong></span><span>Next installment<strong>{money(loanPosition(selectedLoan).installmentDue, selectedLoan.currency)}</strong></span></div>}
          <Field label="M-Pesa phone number" name="phone" defaultValue={selectedLoan?.phone ?? ""} required />
          <Field label="Repayment amount (KES)" name="amount" type="number" min="1" defaultValue={selectedLoan === null ? "" : loanPosition(selectedLoan).installmentDue / 100} required />
          <Button type="submit" disabled={busy}>Request repayment</Button>
        </form>}
        {dialog === "reminder" && <form className="operation-form" onSubmit={onReminder}>
          <p className="quiet-copy">A reminder will be stored as a draft. SMS delivery is not connected.</p>
          {selectedLoan !== null && <div className="reminder-preview">Hello {selectedLoan.borrower}, your {selectedLoan.code} installment is {money(loanPosition(selectedLoan).installmentDue, selectedLoan.currency)}. Contact KoraPay to confirm repayment details.</div>}
          <Button type="submit" disabled={busy}><MessageSquare />Save draft</Button>
        </form>}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, ...props }: ComponentProps<typeof Input> & { label: string }): ReactNode {
  const id = props.id ?? props.name;
  return <label className="field-label" htmlFor={id}>{label}<Input {...props} id={id} /></label>;
}

function CheckboxField({ name, label }: { name: string; label: string }): ReactNode {
  return <label className="checkbox-row"><input type="checkbox" name={name} />{label}</label>;
}

function Metric({ label, value, icon: Icon, note, positive, caution }: { label: string; value: string; icon: LucideIcon; note: string; positive?: boolean; caution?: boolean }): ReactNode {
  const isPositive = positive === true;
  const isCaution = caution === true;
  return <div className={`metric ${isPositive ? "metric-positive" : isCaution ? "metric-caution" : ""}`}><div><span>{label}</span><span className="metric-icon"><Icon /></span></div><strong>{value}</strong><small>{isPositive ? <ArrowUpRight size={13} /> : isCaution ? <Activity size={13} /> : <i />}{note}</small></div>;
}

function StatusPill({ value }: { value: string }): ReactNode {
  const good = ["paid_off", "confirmed", "active", "unlocked", "enrolled"].includes(value);
  const danger = ["overdue", "failed", "locked", "blocked", "suspended"].includes(value);
  return <span className={`status-pill ${good ? "status-good" : danger ? "status-danger" : "status-warning"}`}><i />{value.replaceAll("_", " ")}</span>;
}

function EmptyState({ icon: Icon, title, copy, action, onAction }: { icon: LucideIcon; title: string; copy: string; action?: string; onAction?: () => void }): ReactNode {
  return <div className="empty-state"><Icon /><h3>{title}</h3><p>{copy}</p>{action !== undefined && onAction !== undefined && <Button variant="outline" onClick={onAction}><Plus />{action}</Button>}</div>;
}

function parseCadence(value: string): "daily" | "weekly" | "monthly" | null {
  if (value === "daily" || value === "weekly" || value === "monthly") {
    return value;
  }
  return null;
}

const staffRoleOptions = ["super_admin", "risk_officer", "field_agent", "auditor"] as const;
type StaffRole = (typeof staffRoleOptions)[number];

function isStaffRole(value: string): value is StaffRole {
  return staffRoleOptions.some((role) => role === value);
}

function readFormText(form: FormData, name: string): string {
  return z.string().catch("").parse(form.get(name));
}

function readFormNumber(form: FormData, name: string): number {
  const value = Number(readFormText(form, name));
  return Number.isFinite(value) ? value : 0;
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part.slice(0, 1))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}