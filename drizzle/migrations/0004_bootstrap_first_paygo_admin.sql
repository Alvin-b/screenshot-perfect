CREATE OR REPLACE FUNCTION public.bootstrap_paygo_first_admin(_target_uid uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_email text;
BEGIN
  IF _target_uid IS NULL THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(781026, 1042);

  SELECT lower(btrim(users.email))
  INTO target_email
  FROM auth.users AS users
  WHERE users.id = _target_uid
    AND users.email_confirmed_at IS NOT NULL;

  IF target_email IS DISTINCT FROM 'alvinaojiambo@gmail.com' THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE role = 'super_admin'
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.user_roles
  SET role = 'super_admin',
      status = 'active',
      assigned_by = _target_uid,
      updated_at = now()
  WHERE user_id = _target_uid
    AND role = 'auditor'
    AND status = 'pending';

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.audit_logs (
    owner_id,
    actor_uid,
    actor_email,
    actor_role,
    action,
    target_id,
    summary,
    payload_digest
  ) VALUES (
    _target_uid,
    _target_uid,
    target_email,
    'super_admin',
    'FIRST_ADMIN_BOOTSTRAPPED',
    _target_uid::text,
    'First administrator access activated after verified email sign-in.',
    encode(sha256((_target_uid::text || ':first_admin:' || transaction_timestamp()::text)::bytea), 'hex')
  );

  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.bootstrap_paygo_first_admin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_paygo_first_admin(uuid) TO service_role;