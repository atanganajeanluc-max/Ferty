-- FERTY: atomic offline sale ingestion.
-- A sale, its lines, stock decrements, customer debt and idempotency record
-- either all commit or all roll back.
CREATE OR REPLACE FUNCTION public.ferty_sync_sale_atomic(
  p_operation_id VARCHAR(128),
  p_tenant_id VARCHAR(64),
  p_boutique_id VARCHAR(64),
  p_payload_hash VARCHAR(64),
  p_actor_role VARCHAR(32),
  p_sale JSONB,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_log public.offline_sync_log%ROWTYPE;
  v_log_id VARCHAR(64);
  v_sale_id VARCHAR(64);
  v_existing_sale public.sales%ROWTYPE;
  v_item RECORD;
  v_stock RECORD;
  v_customer_id VARCHAR(64);
  v_balance_due INTEGER;
  v_updated_products JSONB := '[]'::JSONB;
  v_updated_customers JSONB := '[]'::JSONB;
  v_next_stock INTEGER;
  v_next_debt INTEGER;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF COALESCE(BTRIM(p_operation_id), '') = ''
     OR COALESCE(BTRIM(p_tenant_id), '') = ''
     OR COALESCE(BTRIM(p_boutique_id), '') = ''
     OR COALESCE(BTRIM(p_payload_hash), '') = ''
     OR COALESCE(p_actor_role, '') NOT IN ('OWNER', 'FERTY_ADMIN', 'CASHIER')
     OR COALESCE(jsonb_typeof(p_sale), '') <> 'object'
     OR COALESCE(jsonb_typeof(p_items), '') <> 'array' THEN
    RAISE EXCEPTION 'Invalid offline sale payload';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.boutiques WHERE id=p_boutique_id AND tenant_id=p_tenant_id) THEN
    RAISE EXCEPTION 'Boutique is not owned by tenant';
  END IF;
  v_sale_id := p_sale->>'id';
  IF COALESCE(v_sale_id, '') = '' THEN RAISE EXCEPTION 'Sale id is required'; END IF;

  -- Serialize concurrent retries on operation_id and reject payload mutation.
  SELECT * INTO v_log FROM public.offline_sync_log
  WHERE operation_id=p_operation_id FOR UPDATE;
  IF FOUND THEN
    IF v_log.tenant_id <> p_tenant_id OR v_log.boutique_id <> p_boutique_id THEN
      RAISE EXCEPTION 'Operation id belongs to another tenant or boutique';
    END IF;
    IF v_log.payload_hash <> p_payload_hash THEN
      RAISE EXCEPTION 'Operation id reused with a different payload';
    END IF;
    IF v_log.success THEN
      RETURN JSONB_BUILD_OBJECT('alreadySynced', TRUE, 'updatedProducts', v_updated_products, 'updatedCustomers', v_updated_customers);
    END IF;
    UPDATE public.offline_sync_log SET processed_at=v_now, success=TRUE WHERE id=v_log.id;
  ELSE
    v_log_id := 'log-' || SUBSTRING(MD5(p_operation_id) FROM 1 FOR 48);
    INSERT INTO public.offline_sync_log(id,tenant_id,boutique_id,operation_id,entity_type,action,payload_hash,processed_at,success)
    VALUES(v_log_id,p_tenant_id,p_boutique_id,p_operation_id,'SALE','CREATE',p_payload_hash,v_now,TRUE)
    ON CONFLICT (operation_id) DO NOTHING;
    IF NOT FOUND THEN
      SELECT * INTO v_log FROM public.offline_sync_log WHERE operation_id=p_operation_id FOR UPDATE;
      IF v_log.tenant_id <> p_tenant_id OR v_log.boutique_id <> p_boutique_id OR v_log.payload_hash <> p_payload_hash THEN
        RAISE EXCEPTION 'Concurrent operation id conflict';
      END IF;
      IF v_log.success THEN
        RETURN JSONB_BUILD_OBJECT('alreadySynced', TRUE, 'updatedProducts', v_updated_products, 'updatedCustomers', v_updated_customers);
      END IF;
    END IF;
  END IF;

  -- Serialize by sale identifier as well as operation identifier: two devices
  -- cannot race to create the same sale under different operation IDs.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_sale_id, 0));
  SELECT * INTO v_existing_sale FROM public.sales WHERE id=v_sale_id FOR UPDATE;
  IF FOUND THEN
    IF v_existing_sale.tenant_id <> p_tenant_id OR v_existing_sale.boutique_id <> p_boutique_id THEN
      RAISE EXCEPTION 'Sale id belongs to another tenant or boutique';
    END IF;
    IF p_actor_role='CASHIER' THEN RAISE EXCEPTION 'Cashier cannot modify an existing sale'; END IF;
  END IF;

  v_customer_id := NULLIF(p_sale->>'customer_id','');
  v_balance_due := COALESCE(NULLIF(p_sale->>'balance_due','')::INTEGER,0);
  IF v_customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customers WHERE id=v_customer_id AND tenant_id=p_tenant_id AND boutique_id=p_boutique_id
  ) THEN RAISE EXCEPTION 'Customer is not owned by this boutique'; END IF;

  INSERT INTO public.sales (
    id,tenant_id,boutique_id,sale_number,customer_id,customer_name,total_gross,subtotal,
    discount_amount,tax_amount,final_total,amount_paid,amount_tendered,change_given,balance_due,
    payment_method,status,cancel_reason,cashier_name,cashier_role,offline_created,
    local_confirmed_at,sync_status,synced_at,created_at
  ) VALUES (
    v_sale_id,p_tenant_id,p_boutique_id,COALESCE(NULLIF(p_sale->>'sale_number',''),v_sale_id),
    v_customer_id,COALESCE(NULLIF(p_sale->>'customer_name',''),'Client comptoir'),
    COALESCE(NULLIF(p_sale->>'total_gross','')::INTEGER,NULLIF(p_sale->>'subtotal','')::INTEGER,0),
    COALESCE(NULLIF(p_sale->>'subtotal','')::INTEGER,0),
    COALESCE(NULLIF(p_sale->>'discount_amount','')::INTEGER,0),
    COALESCE(NULLIF(p_sale->>'tax_amount','')::INTEGER,0),
    COALESCE(NULLIF(p_sale->>'final_total','')::INTEGER,0),
    COALESCE(NULLIF(p_sale->>'amount_paid','')::INTEGER,0),
    COALESCE(NULLIF(p_sale->>'amount_tendered','')::INTEGER,0),
    COALESCE(NULLIF(p_sale->>'change_given','')::INTEGER,0),v_balance_due,
    COALESCE(NULLIF(p_sale->>'payment_method',''),'CASH'),
    COALESCE(NULLIF(p_sale->>'status',''),'COMPLETED'),
    NULLIF(p_sale->>'cancel_reason',''),
    COALESCE(NULLIF(p_sale->>'cashier_name',''),'Caisse'),
    NULLIF(p_sale->>'cashier_role',''),
    COALESCE(NULLIF(p_sale->>'offline_created','')::BOOLEAN,FALSE),
    COALESCE(NULLIF(p_sale->>'local_confirmed_at','')::TIMESTAMPTZ,v_now),
    'SYNCED',v_now,COALESCE(NULLIF(p_sale->>'created_at','')::TIMESTAMPTZ,v_now)
  ) ON CONFLICT (id) DO UPDATE SET
    sale_number=EXCLUDED.sale_number,customer_id=EXCLUDED.customer_id,customer_name=EXCLUDED.customer_name,
    total_gross=EXCLUDED.total_gross,subtotal=EXCLUDED.subtotal,discount_amount=EXCLUDED.discount_amount,
    tax_amount=EXCLUDED.tax_amount,final_total=EXCLUDED.final_total,amount_paid=EXCLUDED.amount_paid,
    amount_tendered=EXCLUDED.amount_tendered,change_given=EXCLUDED.change_given,balance_due=EXCLUDED.balance_due,
    payment_method=EXCLUDED.payment_method,status=EXCLUDED.status,cancel_reason=EXCLUDED.cancel_reason,
    cashier_name=EXCLUDED.cashier_name,cashier_role=EXCLUDED.cashier_role,offline_created=EXCLUDED.offline_created,
    local_confirmed_at=EXCLUDED.local_confirmed_at,sync_status='SYNCED',synced_at=v_now;

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(
    id TEXT, product_id TEXT, product_name TEXT, unit TEXT, unit_price INTEGER,
    purchase_price_snapshot INTEGER, quantity INTEGER, total_amount INTEGER
  ) LOOP
    IF COALESCE(v_item.id,'')='' OR COALESCE(v_item.quantity,0)<=0 THEN RAISE EXCEPTION 'Invalid sale line'; END IF;
    IF EXISTS (SELECT 1 FROM public.sale_items WHERE id=v_item.id AND (tenant_id<>p_tenant_id OR boutique_id<>p_boutique_id)) THEN
      RAISE EXCEPTION 'Sale line id belongs to another tenant or boutique';
    END IF;
    IF p_actor_role='CASHIER' AND EXISTS (SELECT 1 FROM public.sale_items WHERE id=v_item.id) THEN
      RAISE EXCEPTION 'Cashier cannot overwrite an existing sale line';
    END IF;
    INSERT INTO public.sale_items(id,tenant_id,boutique_id,sale_id,product_id,product_name,unit,unit_price,purchase_price_snapshot,quantity,total_amount)
    VALUES(v_item.id,p_tenant_id,p_boutique_id,v_sale_id,NULLIF(v_item.product_id,''),COALESCE(v_item.product_name,'Article'),COALESCE(v_item.unit,'pièce'),COALESCE(v_item.unit_price,0),COALESCE(v_item.purchase_price_snapshot,0),v_item.quantity,COALESCE(v_item.total_amount,0))
    ON CONFLICT (id) DO UPDATE SET product_id=EXCLUDED.product_id,product_name=EXCLUDED.product_name,unit=EXCLUDED.unit,
      unit_price=EXCLUDED.unit_price,purchase_price_snapshot=EXCLUDED.purchase_price_snapshot,quantity=EXCLUDED.quantity,total_amount=EXCLUDED.total_amount;
  END LOOP;


  IF v_existing_sale.id IS NULL THEN
    FOR v_stock IN
      SELECT product_id, SUM(quantity)::INTEGER AS qty
      FROM jsonb_to_recordset(p_items) AS x(product_id TEXT, quantity INTEGER)
      WHERE NULLIF(product_id,'') IS NOT NULL GROUP BY product_id
    LOOP
      UPDATE public.products SET current_stock=GREATEST(0,current_stock-v_stock.qty),updated_at=v_now
      WHERE id=v_stock.product_id AND tenant_id=p_tenant_id AND boutique_id=p_boutique_id
      RETURNING current_stock INTO v_next_stock;
      IF FOUND THEN
        v_updated_products := v_updated_products || JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('id',v_stock.product_id,'currentStock',v_next_stock));
      ELSIF EXISTS (SELECT 1 FROM public.products WHERE id=v_stock.product_id) THEN
        RAISE EXCEPTION 'Product belongs to another tenant or boutique';
      END IF;
    END LOOP;

    IF v_balance_due>0 AND v_customer_id IS NOT NULL THEN
      UPDATE public.customers SET current_debt=current_debt+v_balance_due,updated_at=v_now
      WHERE id=v_customer_id AND tenant_id=p_tenant_id AND boutique_id=p_boutique_id
      RETURNING current_debt INTO v_next_debt;
      IF FOUND THEN v_updated_customers := JSONB_BUILD_ARRAY(JSONB_BUILD_OBJECT('id',v_customer_id,'currentDebt',v_next_debt)); END IF;
    END IF;
  END IF;

  RETURN JSONB_BUILD_OBJECT('alreadySynced',FALSE,'updatedProducts',v_updated_products,'updatedCustomers',v_updated_customers);
END;
$$;

REVOKE ALL ON FUNCTION public.ferty_sync_sale_atomic(VARCHAR,VARCHAR,VARCHAR,VARCHAR,VARCHAR,JSONB,JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ferty_sync_sale_atomic(VARCHAR,VARCHAR,VARCHAR,VARCHAR,VARCHAR,JSONB,JSONB) TO service_role;
