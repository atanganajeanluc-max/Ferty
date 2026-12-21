-- FERTY: role-separated business table permissions.
-- CASHIER is read-only on catalog/master data and can only create new sales.
-- OWNER / FERTY_ADMIN retain full CRUD within their permitted boutique scope.

CREATE OR REPLACE FUNCTION public.ferty_can_write_boutique(
  target_boutique_id VARCHAR(64),
  target_tenant_id VARCHAR(64)
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.ferty_can_access_boutique(target_boutique_id, target_tenant_id)
    AND public.ferty_current_role() IN ('OWNER', 'FERTY_ADMIN');
$$;

REVOKE ALL ON FUNCTION public.ferty_can_write_boutique(VARCHAR, VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ferty_can_write_boutique(VARCHAR, VARCHAR) TO authenticated, service_role;

-- Catalog and customer master data: cashier SELECT only.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['products','customers','suppliers'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_all_boutique', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select_scoped', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_write_owner', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id))', t || '_select_scoped', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.ferty_can_write_boutique(boutique_id, tenant_id)) WITH CHECK (public.ferty_can_write_boutique(boutique_id, tenant_id))', t || '_write_owner', t);
  END LOOP;
END $$;

-- Sales: cashier may create new sales and read boutique sales, but cannot
-- update/delete existing records. Owners/admins retain full access.
DROP POLICY IF EXISTS sales_all_boutique ON public.sales;
DROP POLICY IF EXISTS sales_select_scoped ON public.sales;
DROP POLICY IF EXISTS sales_insert_scoped ON public.sales;
DROP POLICY IF EXISTS sales_write_owner ON public.sales;
CREATE POLICY sales_select_scoped ON public.sales
  FOR SELECT TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sales_insert_scoped ON public.sales
  FOR INSERT TO authenticated
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sales_write_owner ON public.sales
  FOR UPDATE TO authenticated
  USING (public.ferty_can_write_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_write_boutique(boutique_id, tenant_id));
CREATE POLICY sales_delete_owner ON public.sales
  FOR DELETE TO authenticated
  USING (public.ferty_can_write_boutique(boutique_id, tenant_id));

-- Sale lines follow the same create/read policy as sales.
DROP POLICY IF EXISTS sale_items_all_boutique ON public.sale_items;
DROP POLICY IF EXISTS sale_items_select_scoped ON public.sale_items;
DROP POLICY IF EXISTS sale_items_insert_scoped ON public.sale_items;
DROP POLICY IF EXISTS sale_items_write_owner ON public.sale_items;
CREATE POLICY sale_items_select_scoped ON public.sale_items
  FOR SELECT TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sale_items_insert_scoped ON public.sale_items
  FOR INSERT TO authenticated
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sale_items_write_owner ON public.sale_items
  FOR UPDATE TO authenticated
  USING (public.ferty_can_write_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_write_boutique(boutique_id, tenant_id));
CREATE POLICY sale_items_delete_owner ON public.sale_items
  FOR DELETE TO authenticated
  USING (public.ferty_can_write_boutique(boutique_id, tenant_id));

-- Debt payments can be entered by a cashier, but only owners/admins can edit
-- or remove a recorded payment.
DROP POLICY IF EXISTS debt_payments_all_boutique ON public.debt_payments;
DROP POLICY IF EXISTS debt_payments_select_scoped ON public.debt_payments;
DROP POLICY IF EXISTS debt_payments_insert_scoped ON public.debt_payments;
DROP POLICY IF EXISTS debt_payments_write_owner ON public.debt_payments;
CREATE POLICY debt_payments_select_scoped ON public.debt_payments
  FOR SELECT TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY debt_payments_insert_scoped ON public.debt_payments
  FOR INSERT TO authenticated
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY debt_payments_write_owner ON public.debt_payments
  FOR UPDATE TO authenticated
  USING (public.ferty_can_write_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_write_boutique(boutique_id, tenant_id));
CREATE POLICY debt_payments_delete_owner ON public.debt_payments
  FOR DELETE TO authenticated
  USING (public.ferty_can_write_boutique(boutique_id, tenant_id));

-- Operational/admin tables: cashier read-only; owner/admin full access.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['stock_movements','expenses','cash_closings','store_settings'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_all_boutique', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select_scoped', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_write_owner', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id))', t || '_select_scoped', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.ferty_can_write_boutique(boutique_id, tenant_id)) WITH CHECK (public.ferty_can_write_boutique(boutique_id, tenant_id))', t || '_write_owner', t);
  END LOOP;
END $$;
