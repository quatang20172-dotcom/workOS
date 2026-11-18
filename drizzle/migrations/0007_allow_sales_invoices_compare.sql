CREATE OR REPLACE FUNCTION public.workos_compare_document(p_collection text, p_id text, p_expected jsonb, p_next jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF p_collection NOT IN ('partner-offers','agent-configs','runtime-configs','agent-runs','sales-workspaces','work-requests','agent-tool-grants','agent-skills','mcp-connections','tool-calls','sales-invoices') THEN
    RAISE EXCEPTION 'Unsupported collection';
  END IF;
  UPDATE public.app_docs SET data = p_next - 'id', updated_at = now()
  WHERE collection = p_collection AND id = p_id AND data = p_expected - 'id';
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) TO service_role;
