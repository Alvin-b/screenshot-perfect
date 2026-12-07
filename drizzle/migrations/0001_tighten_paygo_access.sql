DROP POLICY own_role_or_manager ON public.user_roles;
CREATE POLICY own_role_only ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY portfolio_staff_read_loans ON public.loans;
CREATE POLICY portfolio_staff_read_loans ON public.loans FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR assigned_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer','auditor'])));
DROP POLICY portfolio_staff_read_repayment_requests ON public.repayment_requests;
CREATE POLICY portfolio_staff_read_repayment_requests ON public.repayment_requests FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR assigned_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer','auditor'])));
DROP POLICY portfolio_staff_read_payments ON public.payments;
CREATE POLICY portfolio_staff_read_payments ON public.payments FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR assigned_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer','auditor'])));
DROP POLICY portfolio_staff_read_devices ON public.devices;
CREATE POLICY portfolio_staff_read_devices ON public.devices FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR assigned_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer','auditor'])));
DROP POLICY portfolio_staff_read_device_tests ON public.device_tests;
CREATE POLICY portfolio_staff_read_device_tests ON public.device_tests FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR assigned_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer','auditor'])));
DROP POLICY assigned_staff_read_kyc ON public.kyc_applications;
CREATE POLICY assigned_staff_read_kyc ON public.kyc_applications FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR assigned_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer'])));
DROP POLICY risk_or_assigned_staff_read_borrower_pii ON public.borrower_pii;
CREATE POLICY risk_or_assigned_staff_read_borrower_pii ON public.borrower_pii FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR owner_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer'])));
DROP POLICY portfolio_staff_read_sms_reminders ON public.sms_reminders;
CREATE POLICY portfolio_staff_read_sms_reminders ON public.sms_reminders FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR assigned_agent_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer','auditor'])));
DROP POLICY portfolio_staff_read_audit_logs ON public.audit_logs;
CREATE POLICY portfolio_staff_read_audit_logs ON public.audit_logs FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles AS active_role WHERE active_role.user_id = (select auth.uid()) AND active_role.status = 'active' AND active_role.role = ANY(ARRAY['super_admin','risk_officer','auditor'])));

CREATE POLICY client_denied_identity_mappings ON public.identity_mappings FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY client_denied_dpc_devices ON public.dpc_devices FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY client_denied_dpc_enrollment_tokens ON public.dpc_enrollment_tokens FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY client_denied_dpc_device_commands ON public.dpc_device_commands FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

REVOKE ALL ON FUNCTION public.claim_dpc_enrollment(text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_dpc_enrollment(text,text,text,text,text) TO service_role;
REVOKE ALL ON FUNCTION public.verify_dpc_device_token(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_dpc_device_token(text,text) TO service_role;
DROP FUNCTION public.has_any_role(uuid,text[]);
DROP FUNCTION public.has_role(uuid,text);