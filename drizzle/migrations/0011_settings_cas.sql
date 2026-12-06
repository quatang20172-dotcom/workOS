CREATE FUNCTION public.workos_settings_cas(p_changes jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE doc jsonb; audit_log jsonb; change jsonb; entry jsonb; setting_key text; scope text;
  setting_path text[]; desired jsonb; allowed text[]; applied boolean := false;
BEGIN
  IF jsonb_typeof(p_changes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_changes) NOT BETWEEN 1 AND 16 THEN
    RAISE EXCEPTION 'Thay đổi cài đặt không hợp lệ.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('studio-settings',0));
  SELECT data INTO doc FROM public.app_globals WHERE slug='studio-settings' FOR UPDATE;
  doc := coalesce(doc,'{}');
  audit_log := coalesce(nullif(doc->'settingsAudit','null'),'[]');
  FOR change IN SELECT value FROM jsonb_array_elements(p_changes) LOOP
    scope := change->>'scope';
    entry := change->'audit';
    allowed := CASE change->>'section'
      WHEN 'phap-ly' THEN ARRAY['legalVersion','legalTerms','legalPrivacy','legalRefund']
      WHEN 'doanh-nghiep' THEN ARRAY['studioName','logoUrl','supportContact','hours']
      WHEN 'bao-gia' THEN ARRAY['quoteTtlH','depositPct','smallOrder','extraRevision']
      WHEN 'thanh-toan' THEN ARRAY['gateway','bankName','bankAccount','accountName','qrTtlMin']
      WHEN 'hoa-don' THEN ARRAY['businessName','taxId']
      WHEN 'ai-chi-phi' THEN ARRAY['aiEnabled','modelBudgetPct','monthlyBudgetUsd','orderBudgetUsd']
      WHEN 'thong-bao' THEN ARRAY['notificationDefaults']
      WHEN 'bao-mat' THEN ARRAY['passwordMinLength','sessionMinutes']
      WHEN 'agentDefaults' THEN ARRAY[scope]
      WHEN 'productionPlanning' THEN ARRAY['productionPlanning']
      WHEN 'notificationOutbox' THEN ARRAY['notificationOutbox']
    END;
    IF allowed IS NULL OR (change->>'section'='agentDefaults' AND NOT coalesce(scope ~ '^.{1,160}:(production|quality)$',false)) OR
      jsonb_typeof(change->'expected') IS DISTINCT FROM 'object' OR jsonb_typeof(change->'patch') IS DISTINCT FROM 'object' OR change->'patch'='{}'::jsonb THEN
      RAISE EXCEPTION 'Thay đổi cài đặt không hợp lệ.';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_object_keys(change->'expected') AS keys(key) WHERE NOT (key=ANY(allowed))) OR
       EXISTS (SELECT 1 FROM jsonb_object_keys(change->'patch') AS keys(key) WHERE NOT (key=ANY(allowed)) OR NOT (change->'expected' ? key)) THEN
      RAISE EXCEPTION 'Trường cài đặt không hợp lệ.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM jsonb_each(change->'patch') AS patch(key,value)
      WHERE coalesce(doc #> CASE WHEN change->>'section'='agentDefaults' THEN ARRAY['agentDefaults',key] ELSE ARRAY[key] END,'null') <> value
    ) THEN CONTINUE; END IF;
    FOR setting_key IN SELECT jsonb_object_keys(change->'expected') LOOP
      setting_path := CASE WHEN change->>'section'='agentDefaults' THEN ARRAY['agentDefaults',setting_key] ELSE ARRAY[setting_key] END;
      IF coalesce(doc #> setting_path,'null') IS DISTINCT FROM change->'expected'->setting_key THEN
        RAISE EXCEPTION USING ERRCODE='40001', MESSAGE='Cài đặt đã thay đổi. Tải lại trước khi lưu.';
      END IF;
    END LOOP;
    FOR setting_key,desired IN SELECT key,value FROM jsonb_each(change->'patch') LOOP
      IF change->>'section'='agentDefaults' THEN
        IF jsonb_typeof(desired) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Trợ lý mặc định không hợp lệ.'; END IF;
        doc := jsonb_set(doc,'{agentDefaults}',coalesce(nullif(doc->'agentDefaults','null'),'{}')||jsonb_build_object(setting_key,desired));
      ELSE
        doc := doc||jsonb_build_object(setting_key,desired);
      END IF;
    END LOOP;
    IF entry IS NOT NULL THEN
      IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR nullif(entry->>'id','') IS NULL OR nullif(entry->>'actor','') IS NULL OR
        entry->>'section' IS DISTINCT FROM change->>'section' OR jsonb_typeof(audit_log) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Nhật ký cài đặt không hợp lệ.';
      END IF;
      audit_log := audit_log||jsonb_build_array(entry);
    ELSIF change->>'section' NOT IN ('productionPlanning','notificationOutbox') THEN
      RAISE EXCEPTION 'Thiếu nhật ký cài đặt.';
    END IF;
    applied := true;
  END LOOP;
  IF applied THEN
    IF doc ? 'settingsAudit' OR audit_log <> '[]'::jsonb THEN
      SELECT jsonb_set(doc,'{settingsAudit}',coalesce(jsonb_agg(value ORDER BY idx),'[]')) INTO doc
        FROM (SELECT value,idx FROM jsonb_array_elements(audit_log) WITH ORDINALITY AS audit(value,idx) ORDER BY idx DESC LIMIT 200) retained;
    END IF;
    INSERT INTO public.app_globals(slug,data) VALUES ('studio-settings',doc)
      ON CONFLICT (slug) DO UPDATE SET data=excluded.data,updated_at=now();
  END IF;
  RETURN doc;
END $$;
REVOKE ALL ON FUNCTION public.workos_settings_cas(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_settings_cas(jsonb) TO service_role;
