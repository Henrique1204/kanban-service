CREATE FUNCTION public.set_audit_timestamps()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := statement_timestamp();
  ELSE
    NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;
