CREATE OR REPLACE FUNCTION public.workos_compare_document(p_collection text, p_id text, p_expected jsonb, p_next jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF p_collection NOT IN ('partner-offers','agent-configs','runtime-configs','agent-runs','sales-workspaces','work-requests','agent-tool-grants','agent-skills','mcp-connections','tool-calls','sales-invoices','review-rounds') THEN
    RAISE EXCEPTION 'Unsupported collection';
  END IF;
  UPDATE public.app_docs SET data = p_next - 'id', updated_at = now()
  WHERE collection = p_collection AND id = p_id AND data = p_expected - 'id';
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) TO service_role;


-- All review mutations serialize on the same order lock, then lock order before round.
CREATE OR REPLACE FUNCTION public.workos_open_review_round(
  p_order text, p_version integer, p_stage text, p_actor text, p_submit boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o jsonb; r jsonb; rid text; stamp timestamptz := now();
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('review-order:' || p_order, 0));
  SELECT data INTO o FROM public.app_docs WHERE collection='orders' AND id=p_order FOR UPDATE;
  IF o IS NULL OR o->>'status' IN ('completed','canceled','awaiting_deposit') THEN RAISE EXCEPTION 'Đơn không còn nhận duyệt.'; END IF;
  IF p_stage NOT IN ('internal_qc','client') OR p_version IS NULL OR p_version < 1 THEN RAISE EXCEPTION 'Vòng duyệt không hợp lệ.'; END IF;
  rid := 'review-' || p_order || '-' || p_version || '-' || p_stage;
  SELECT data INTO r FROM public.app_docs WHERE collection='review-rounds' AND id=rid FOR UPDATE;
  IF r IS NOT NULL THEN RETURN r || jsonb_build_object('id',rid); END IF;
  IF p_submit THEN
    IF p_stage <> 'internal_qc' OR p_version <> coalesce((o->>'version')::integer,0)+1 OR o->>'jobState' NOT IN ('queued','assigned','running','revision_requested') THEN RAISE EXCEPTION 'Phiên bản không còn hiện hành.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.app_docs WHERE collection='order-assets' AND data->>'order'=p_order AND data->>'kind'='preview' AND (data->>'version')::integer=p_version) THEN RAISE EXCEPTION 'Tải bản nháp lên trước khi gửi duyệt.'; END IF;
  ELSIF p_version <> (o->>'version')::integer THEN RAISE EXCEPTION 'Phiên bản không còn hiện hành.';
  END IF;
  IF p_stage='client' AND NOT EXISTS (SELECT 1 FROM public.app_docs WHERE collection='review-rounds' AND data->>'order'=p_order AND (data->>'version')::integer=p_version AND data->>'stage'='internal_qc' AND data->>'status'='approved') THEN RAISE EXCEPTION 'QC chưa duyệt phiên bản này.'; END IF;
  r := jsonb_build_object('order',p_order,'version',p_version,'stage',p_stage,'status','pending','dueAt',null,'createdAt',stamp,'updatedAt',stamp);
  INSERT INTO public.app_docs(collection,id,data) VALUES ('review-rounds',rid,r);
  o := o || jsonb_build_object('version',p_version,'jobState',CASE WHEN p_stage='internal_qc' THEN 'pending_approval' ELSE 'client_review' END,'updatedAt',stamp,'events',coalesce(o->'events','[]'::jsonb) || jsonb_build_array(jsonb_build_object('id',rid||'-open','t',floor(extract(epoch from stamp)*1000),'actor','owner','actorId',p_actor,'roundId',rid,'version',p_version,'text',CASE WHEN p_stage='internal_qc' THEN 'Mở vòng QC nội bộ' ELSE 'Mở vòng duyệt khách hàng' END,'internal',p_stage='internal_qc')));
  UPDATE public.app_docs SET data=o,updated_at=stamp WHERE collection='orders' AND id=p_order;
  RETURN r || jsonb_build_object('id',rid);
END $$;

CREATE OR REPLACE FUNCTION public.workos_decide_review_round(
  p_round text, p_expected jsonb, p_actor text, p_decision text, p_note text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE oid text; o jsonb; r jsonb; stamp timestamptz := now(); delta integer := 0; note text := btrim(coalesce(p_note,''));
BEGIN
  SELECT data->>'order' INTO oid FROM public.app_docs WHERE collection='review-rounds' AND id=p_round;
  IF oid IS NULL THEN RAISE EXCEPTION 'Không tìm thấy vòng duyệt.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('review-order:' || oid, 0));
  SELECT data INTO o FROM public.app_docs WHERE collection='orders' AND id=oid FOR UPDATE;
  SELECT data INTO r FROM public.app_docs WHERE collection='review-rounds' AND id=p_round FOR UPDATE;
  IF r IS NULL OR r->>'order' <> oid OR o IS NULL THEN RAISE EXCEPTION 'Không tìm thấy vòng duyệt.'; END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved','approved_with_changes','changes_requested') THEN RAISE EXCEPTION 'Quyết định không hợp lệ.'; END IF;
  IF r->>'stage'='internal_qc' AND p_decision='approved_with_changes' THEN RAISE EXCEPTION 'QC cần duyệt hoặc yêu cầu sửa trước khi gửi khách.'; END IF;
  IF r->>'status'<>'pending' THEN
    IF r->>'status'=p_decision THEN RETURN r || jsonb_build_object('id',p_round); END IF;
    RAISE EXCEPTION 'Vòng duyệt đã có quyết định khác.';
  END IF;
  IF o->>'status' IN ('completed','canceled','awaiting_deposit') OR (r->>'version')::integer <> (o->>'version')::integer THEN RAISE EXCEPTION 'Phiên bản không còn hiện hành.'; END IF;
  IF p_expected IS NULL OR r <> p_expected - 'id' THEN RAISE EXCEPTION 'Dữ liệu vừa thay đổi. Tải lại trước khi tiếp tục.'; END IF;
  IF length(note)>3000 THEN RAISE EXCEPTION 'Ghi chú tối đa 3.000 ký tự.'; END IF;
  IF p_decision='approved_with_changes' AND note='' THEN RAISE EXCEPTION 'Duyệt kèm sửa cần có góp ý.'; END IF;
  IF r->>'stage'='client' AND p_decision='changes_requested' THEN
    IF coalesce((o->>'includedRevisions')::integer,0)+coalesce((o->>'extraRevisions')::integer,0)-coalesce((o->>'usedRevisions')::integer,0)<=0 THEN RAISE EXCEPTION 'Đơn đã hết lượt sửa.'; END IF;
    delta := 1;
  END IF;
  r := r || jsonb_build_object('status',p_decision,'decidedBy',p_actor,'decidedAt',stamp,'note',note,'updatedAt',stamp);
  IF p_decision='approved_with_changes' THEN
    r := r || jsonb_build_object('minorChangesStatus','pending_studio');
    INSERT INTO public.app_docs(collection,id,data) VALUES ('review-comments','review-note-'||p_round,jsonb_build_object('order',oid,'customer',o->>'customer','version',r->'version','round',p_round,'assetKey','0','assetLabel','Sửa nhỏ chờ Studio xác nhận','viewport','desktop','kind','pin','x',0,'y',0,'text',note,'authorRole','client','status','open','replies','[]'::jsonb,'createdAt',stamp,'updatedAt',stamp));
  END IF;
  o := o || jsonb_build_object('usedRevisions',coalesce((o->>'usedRevisions')::integer,0)+delta,'jobState',CASE WHEN p_decision='changes_requested' THEN 'revision_requested' WHEN r->>'stage'='internal_qc' THEN 'pending_approval' ELSE 'accepted' END,'updatedAt',stamp);
  IF r->>'stage'='client' AND p_decision<>'changes_requested' THEN o := o || jsonb_build_object('status',CASE WHEN coalesce((o->>'paid')::numeric,0)<coalesce((o->>'total')::numeric,0) THEN 'awaiting_final' ELSE 'completed' END); END IF;
  IF r->>'stage'='client' AND p_decision<>'changes_requested' THEN
    IF o->>'status'='awaiting_final' THEN
      INSERT INTO public.app_docs(collection,id,data) VALUES ('payments','review-final-'||p_round,jsonb_build_object('reference','REVIEW-'||p_round,'order',oid,'customer',o->>'customer','kind','final','method','qr','amount',(o->>'total')::numeric-coalesce((o->>'paid')::numeric,0),'status','pending','createdAt',stamp,'updatedAt',stamp,'expiresAt',stamp+make_interval(mins => coalesce((SELECT (data->>'qrTtlMin')::integer FROM public.app_globals WHERE slug='studio-settings'),30))));
    ELSE
      o := o || jsonb_build_object('completedAt',coalesce(o->>'completedAt',stamp::text));
      IF o->>'deliveredAt' IS NULL AND EXISTS (SELECT 1 FROM public.app_docs WHERE collection='order-assets' AND data->>'order'=oid AND data->>'kind'='original') THEN o := o || jsonb_build_object('deliveredAt',stamp); END IF;
    END IF;
  END IF;
  o := o || jsonb_build_object('events',coalesce(o->'events','[]'::jsonb)||jsonb_build_array(jsonb_build_object('id',p_round||'-decide','t',floor(extract(epoch from stamp)*1000),'actor',CASE WHEN r->>'stage'='internal_qc' THEN 'owner' ELSE 'client' END,'actorId',p_actor,'roundId',p_round,'version',r->'version','text','Quyết định duyệt: '||p_decision||CASE WHEN note<>'' THEN ' · '||note ELSE '' END,'internal',r->>'stage'='internal_qc')));
  UPDATE public.app_docs SET data=r,updated_at=stamp WHERE collection='review-rounds' AND id=p_round;
  UPDATE public.app_docs SET data=o,updated_at=stamp WHERE collection='orders' AND id=oid;
  RETURN r || jsonb_build_object('id',p_round);
END $$;

CREATE OR REPLACE FUNCTION public.workos_set_review_due(p_round text,p_actor text,p_due timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE oid text; o jsonb; r jsonb; stamp timestamptz := now();
BEGIN
  SELECT data->>'order' INTO oid FROM public.app_docs WHERE collection='review-rounds' AND id=p_round;
  IF oid IS NULL THEN RAISE EXCEPTION 'Không tìm thấy vòng duyệt.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('review-order:' || oid,0));
  SELECT data INTO o FROM public.app_docs WHERE collection='orders' AND id=oid FOR UPDATE;
  SELECT data INTO r FROM public.app_docs WHERE collection='review-rounds' AND id=p_round FOR UPDATE;
  IF o IS NULL OR r IS NULL OR r->>'order'<>oid OR r->>'status'<>'pending' OR o->>'status' IN ('completed','canceled','awaiting_deposit') OR (r->>'version')::integer<>(o->>'version')::integer THEN RAISE EXCEPTION 'Vòng duyệt đã kết thúc hoặc không còn hiện hành.'; END IF;
  IF (r->>'dueAt')::timestamptz IS NOT DISTINCT FROM p_due THEN RETURN r || jsonb_build_object('id',p_round); END IF;
  r := r || jsonb_build_object('dueAt',p_due,'remindedAt',null,'updatedAt',stamp);
  o := o || jsonb_build_object('updatedAt',stamp,'events',coalesce(o->'events','[]'::jsonb)||jsonb_build_array(jsonb_build_object('id',p_round||'-due-'||stamp::text,'t',floor(extract(epoch from stamp)*1000),'actor','owner','actorId',p_actor,'roundId',p_round,'version',r->'version','text','Đổi hạn phản hồi: '||coalesce(p_due::text,'Không đặt hạn'),'internal',r->>'stage'='internal_qc')));
  UPDATE public.app_docs SET data=r,updated_at=stamp WHERE collection='review-rounds' AND id=p_round;
  UPDATE public.app_docs SET data=o,updated_at=stamp WHERE collection='orders' AND id=oid;
  RETURN r || jsonb_build_object('id',p_round);
END $$;

REVOKE ALL ON FUNCTION public.workos_open_review_round(text,integer,text,text,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.workos_decide_review_round(text,jsonb,text,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.workos_set_review_due(text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_open_review_round(text,integer,text,text,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.workos_decide_review_round(text,jsonb,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.workos_set_review_due(text,text,timestamptz) TO service_role;


CREATE OR REPLACE FUNCTION public.workos_accept_review_changes(p_round text,p_actor text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE oid text; o jsonb; r jsonb; stamp timestamptz := now();
BEGIN
  SELECT data->>'order' INTO oid FROM public.app_docs WHERE collection='review-rounds' AND id=p_round;
  IF oid IS NULL THEN RAISE EXCEPTION 'Không tìm thấy vòng duyệt.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('review-order:' || oid,0));
  SELECT data INTO o FROM public.app_docs WHERE collection='orders' AND id=oid FOR UPDATE;
  SELECT data INTO r FROM public.app_docs WHERE collection='review-rounds' AND id=p_round FOR UPDATE;
  IF o IS NULL OR r IS NULL OR r->>'order'<>oid OR r->>'stage'<>'client' OR r->>'status'<>'approved_with_changes' THEN RAISE EXCEPTION 'Không có sửa nhỏ chờ xác nhận.'; END IF;
  IF r->>'minorChangesStatus'='accepted' THEN RETURN r || jsonb_build_object('id',p_round); END IF;
  IF o->>'status' IN ('canceled','awaiting_deposit') OR (r->>'version')::integer<>(o->>'version')::integer THEN RAISE EXCEPTION 'Phiên bản không còn hiện hành.'; END IF;
  r := r || jsonb_build_object('minorChangesStatus','accepted','updatedAt',stamp);
  o := o || jsonb_build_object('updatedAt',stamp,'events',coalesce(o->'events','[]'::jsonb)||jsonb_build_array(jsonb_build_object('id',p_round||'-minor','t',floor(extract(epoch from stamp)*1000),'actor','owner','actorId',p_actor,'roundId',p_round,'version',r->'version','text','Studio chấp thuận sửa nhỏ miễn phí','internal',false)));
  UPDATE public.app_docs SET data=r,updated_at=stamp WHERE collection='review-rounds' AND id=p_round;
  UPDATE public.app_docs SET data=o,updated_at=stamp WHERE collection='orders' AND id=oid;
  RETURN r || jsonb_build_object('id',p_round);
END $$;
REVOKE ALL ON FUNCTION public.workos_accept_review_changes(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_accept_review_changes(text,text) TO service_role;
