-- FERTY: atomic Mobile Money payment confirmation and subscription activation.
-- Both functions execute inside one PostgreSQL transaction. Any raised exception
-- rolls back the payment status and subscription mutation together.

CREATE OR REPLACE FUNCTION public.ferty_activate_subscription_from_webhook(
  p_transaction_reference VARCHAR(128),
  p_tenant_id VARCHAR(64),
  p_plan_id VARCHAR(32),
  p_operator VARCHAR(32),
  p_phone_number VARCHAR(32),
  p_amount_fcfa INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment_id VARCHAR(64);
  v_subscription_id VARCHAR(64);
  v_expires_at TIMESTAMPTZ;
BEGIN
  IF COALESCE(BTRIM(p_transaction_reference), '') = ''
     OR COALESCE(BTRIM(p_tenant_id), '') = ''
     OR COALESCE(BTRIM(p_phone_number), '') = ''
     OR COALESCE(p_plan_id, '') NOT IN ('START', 'BUSINESS', 'PRO')
     OR COALESCE(p_operator, '') NOT IN ('MTN_MOMO', 'ORANGE_MONEY')
     OR p_amount_fcfa IS NULL OR p_amount_fcfa <= 0 THEN
    RAISE EXCEPTION 'Invalid payment confirmation payload';
  END IF;

  INSERT INTO public.payment_transactions (
    id, tenant_id, plan_id, operator, transaction_reference,
    phone_number, amount_fcfa, currency, status, verified_by, verified_at
  ) VALUES (
    'pay-' || SUBSTRING(MD5(p_transaction_reference) FROM 1 FOR 48),
    p_tenant_id, p_plan_id, p_operator, p_transaction_reference,
    p_phone_number, p_amount_fcfa, 'XAF', 'CONFIRMED',
    'MOBILE_MONEY_WEBHOOK', NOW()
  )
  ON CONFLICT (transaction_reference) DO NOTHING
  RETURNING id INTO v_payment_id;

  IF v_payment_id IS NULL THEN
    RAISE EXCEPTION 'Payment reference already processed';
  END IF;

  INSERT INTO public.subscriptions (
    id, tenant_id, plan_id, status, started_at, trial_expires_at,
    current_period_expires_at, explicit_auto_renew_consent,
    last_payment_reference, last_payment_operator, created_at, updated_at
  ) VALUES (
    'sub-' || SUBSTRING(MD5(p_tenant_id) FROM 1 FOR 48), p_tenant_id, p_plan_id, 'ACTIVE', NOW(), NULL,
    NOW() + INTERVAL '30 days', FALSE,
    p_transaction_reference, p_operator, NOW(), NOW()
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    plan_id = EXCLUDED.plan_id,
    status = 'ACTIVE',
    current_period_expires_at = GREATEST(public.subscriptions.current_period_expires_at, NOW()) + INTERVAL '30 days',
    explicit_auto_renew_consent = FALSE,
    last_payment_reference = EXCLUDED.last_payment_reference,
    last_payment_operator = EXCLUDED.last_payment_operator,
    updated_at = NOW()
  RETURNING id, current_period_expires_at INTO v_subscription_id, v_expires_at;

  RETURN JSONB_BUILD_OBJECT(
    'paymentId', v_payment_id,
    'subscriptionId', v_subscription_id,
    'tenantId', p_tenant_id,
    'planId', p_plan_id,
    'status', 'ACTIVE',
    'expiresAt', v_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ferty_verify_pending_subscription_payment(
  p_transaction_reference VARCHAR(128),
  p_tenant_id VARCHAR(64),
  p_plan_id VARCHAR(32),
  p_verified_by VARCHAR(64)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payment_transactions%ROWTYPE;
  v_subscription_id VARCHAR(64);
  v_expires_at TIMESTAMPTZ;
BEGIN
  SELECT * INTO v_payment
  FROM public.payment_transactions
  WHERE transaction_reference = p_transaction_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending payment reference not found';
  END IF;
  IF v_payment.status <> 'PENDING_VERIFICATION' THEN
    RAISE EXCEPTION 'Payment is not pending or already confirmed';
  END IF;
  IF v_payment.tenant_id <> p_tenant_id OR v_payment.plan_id <> p_plan_id THEN
    RAISE EXCEPTION 'Payment tenant or plan mismatch';
  END IF;
  IF COALESCE(BTRIM(p_verified_by), '') = '' THEN
    RAISE EXCEPTION 'Verifier identity is required';
  END IF;

  UPDATE public.payment_transactions
  SET status = 'CONFIRMED', verified_by = p_verified_by, verified_at = NOW()
  WHERE id = v_payment.id;

  INSERT INTO public.subscriptions (
    id, tenant_id, plan_id, status, started_at, trial_expires_at,
    current_period_expires_at, explicit_auto_renew_consent,
    last_payment_reference, last_payment_operator, created_at, updated_at
  ) VALUES (
    'sub-' || SUBSTRING(MD5(p_tenant_id) FROM 1 FOR 48), p_tenant_id, p_plan_id, 'ACTIVE', NOW(), NULL,
    NOW() + INTERVAL '30 days', FALSE,
    p_transaction_reference, 'MANUAL_ADMIN', NOW(), NOW()
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    plan_id = EXCLUDED.plan_id,
    status = 'ACTIVE',
    current_period_expires_at = GREATEST(public.subscriptions.current_period_expires_at, NOW()) + INTERVAL '30 days',
    explicit_auto_renew_consent = FALSE,
    last_payment_reference = EXCLUDED.last_payment_reference,
    last_payment_operator = EXCLUDED.last_payment_operator,
    updated_at = NOW()
  RETURNING id, current_period_expires_at INTO v_subscription_id, v_expires_at;

  RETURN JSONB_BUILD_OBJECT(
    'paymentId', v_payment.id,
    'subscriptionId', v_subscription_id,
    'tenantId', p_tenant_id,
    'planId', p_plan_id,
    'status', 'ACTIVE',
    'expiresAt', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ferty_activate_subscription_from_webhook(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ferty_verify_pending_subscription_payment(VARCHAR, VARCHAR, VARCHAR, VARCHAR) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ferty_activate_subscription_from_webhook(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.ferty_verify_pending_subscription_payment(VARCHAR, VARCHAR, VARCHAR, VARCHAR) TO service_role;
