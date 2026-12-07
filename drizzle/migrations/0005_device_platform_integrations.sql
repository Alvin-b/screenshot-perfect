-- Hardware identity and provider-backed platform integration fields.
-- Apply through the project's managed database migration workflow before enabling
-- production enrollment or device enforcement.
ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS serial_number text,
  ADD COLUMN IF NOT EXISTS imei text,
  ADD COLUMN IF NOT EXISTS mdm_udid text,
  ADD COLUMN IF NOT EXISTS mdm_push_topic text,
  ADD COLUMN IF NOT EXISTS mdm_auth_token_hash text;

ALTER TABLE public.dpc_devices
  ADD COLUMN IF NOT EXISTS serial_number text,
  ADD COLUMN IF NOT EXISTS imei text;

CREATE OR REPLACE FUNCTION public.claim_dpc_enrollment_v2(
  _token_hash text, _api_token_hash text, _model text, _android_version text,
  _app_version text, _serial_number text, _imei text
) RETURNS TABLE(out_device_id text, out_paid_until_ms bigint, out_lease_seq bigint, out_grace_hours integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE token_record public.dpc_enrollment_tokens%ROWTYPE;
BEGIN
  IF _token_hash !~ '^[a-f0-9]{64}$' OR _api_token_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid enrollment token.' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(trim(_serial_number), '') IS NULL OR NULLIF(trim(_imei), '') IS NULL THEN
    RAISE EXCEPTION 'Hardware identifiers are required.' USING ERRCODE = '22023';
  END IF;
  SELECT enrollment.* INTO token_record FROM public.dpc_enrollment_tokens AS enrollment
    WHERE enrollment.token_hash = _token_hash FOR UPDATE;
  IF NOT FOUND OR token_record.consumed_at IS NOT NULL OR token_record.expires_at <= now() THEN
    RAISE EXCEPTION 'Enrollment token is expired or already used.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.dpc_devices AS enrolled
             WHERE enrolled.device_id = token_record.device_id AND enrolled.status = 'active') THEN
    RAISE EXCEPTION 'This device already has an active DPC enrollment.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.devices AS known
             WHERE (known.serial_number = trim(_serial_number) OR known.imei = trim(_imei))
               AND known.id <> token_record.device_id) THEN
    RAISE EXCEPTION 'Hardware identifier is already bound to another device.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.dpc_enrollment_tokens SET consumed_at = now() WHERE token_hash = _token_hash;
  INSERT INTO public.dpc_devices
    (device_id,api_token_hash,status,model,android_version,app_version,serial_number,imei)
  VALUES
    (token_record.device_id,_api_token_hash,'active',left(COALESCE(NULLIF(trim(_model),''),'Android device'),100),
     left(COALESCE(_android_version,''),40),left(COALESCE(_app_version,''),40),
     left(trim(_serial_number),128),left(trim(_imei),32))
  ON CONFLICT (device_id) DO UPDATE SET api_token_hash = EXCLUDED.api_token_hash,status = 'active',
    model = EXCLUDED.model,android_version = EXCLUDED.android_version,app_version = EXCLUDED.app_version,
    serial_number = EXCLUDED.serial_number,imei = EXCLUDED.imei,enrolled_at = now(),last_seen_at = now();
  UPDATE public.devices SET enrollment_status = 'enrolled',serial_number = trim(_serial_number),imei = trim(_imei),updated_at = now()
    WHERE id = token_record.device_id;
  RETURN QUERY SELECT token_record.device_id,floor(extract(epoch FROM token_record.paid_until) * 1000)::bigint,
    token_record.lease_seq,token_record.grace_hours;
END; $$;
REVOKE ALL ON FUNCTION public.claim_dpc_enrollment_v2(text,text,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_dpc_enrollment_v2(text,text,text,text,text,text,text) TO anon, authenticated, service_role;

CREATE UNIQUE INDEX IF NOT EXISTS devices_serial_number_unique_idx
  ON public.devices (serial_number)
  WHERE serial_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS devices_imei_unique_idx
  ON public.devices (imei)
  WHERE imei IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS devices_mdm_udid_unique_idx
  ON public.devices (mdm_udid)
  WHERE mdm_udid IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.mdm_enrollment_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  device_id text NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  created_by_uid uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.mdm_enrollment_tokens TO service_role;
ALTER TABLE public.mdm_enrollment_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS client_denied_mdm_enrollment_tokens ON public.mdm_enrollment_tokens;
CREATE POLICY client_denied_mdm_enrollment_tokens
  ON public.mdm_enrollment_tokens FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.mdm_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  request_type text NOT NULL CHECK (request_type IN ('EnableLostMode','DisableLostMode','DeviceInformation','EraseDevice')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','acknowledged','failed')),
  result jsonb,
  issued_by_uid uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  acknowledged_at timestamptz
);
GRANT ALL ON public.mdm_commands TO service_role;
ALTER TABLE public.mdm_commands ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS client_denied_mdm_commands ON public.mdm_commands;
CREATE POLICY client_denied_mdm_commands
  ON public.mdm_commands FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
CREATE INDEX IF NOT EXISTS mdm_commands_device_status_idx
  ON public.mdm_commands (device_id, status, created_at);

ALTER TABLE public.devices
  DROP CONSTRAINT IF EXISTS devices_platform_enforcement_mode_check;
ALTER TABLE public.devices
  ADD CONSTRAINT devices_platform_enforcement_mode_check CHECK (
    (platform = 'android_dpc' AND enforcement_mode = 'offline_lease') OR
    (platform = 'apple_mdm' AND enforcement_mode = 'remote_lost_mode')
  ) NOT VALID;
ALTER TABLE public.devices VALIDATE CONSTRAINT devices_platform_enforcement_mode_check;
