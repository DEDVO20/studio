DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bodegastore_backend') THEN
    CREATE ROLE bodegastore_backend NOLOGIN NOBYPASSRLS;
  ELSIF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = 'bodegastore_backend' AND (rolcanlogin OR rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'bodegastore_backend must be a non-login role without elevated privileges';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO bodegastore_backend;

DO $$
DECLARE
  table_name text;
  browser_role text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'customers', 'products', 'invoices', 'payments',
    'inventory_movements', 'expenses', 'settings', 'crate_movements'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, bodegastore_backend', table_name);

    FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, browser_role);
      END IF;
    END LOOP;

    IF table_name = ANY (ARRAY['customers', 'products', 'expenses']) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO bodegastore_backend', table_name);
    ELSIF table_name = ANY (ARRAY['payments', 'inventory_movements', 'crate_movements']) THEN
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO bodegastore_backend', table_name);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.%I TO bodegastore_backend', table_name);
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS backend_access ON public.%I', table_name);
    IF table_name = ANY (ARRAY['payments', 'inventory_movements', 'crate_movements']) THEN
      EXECUTE format('DROP POLICY IF EXISTS backend_read ON public.%I', table_name);
      EXECUTE format('DROP POLICY IF EXISTS backend_append ON public.%I', table_name);
      EXECUTE format('CREATE POLICY backend_read ON public.%I FOR SELECT TO bodegastore_backend USING (true)', table_name);
      EXECUTE format('CREATE POLICY backend_append ON public.%I FOR INSERT TO bodegastore_backend WITH CHECK (true)', table_name);
    ELSE
      EXECUTE format('CREATE POLICY backend_access ON public.%I TO bodegastore_backend USING (true) WITH CHECK (true)', table_name);
    END IF;
  END LOOP;
END
$$;
