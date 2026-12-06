CREATE FUNCTION public.workos_commercial_stage(p_order jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN p_order->>'status' IN ('canceled','rejected','expired') THEN NULL
    WHEN p_order->'deliveredAt' NOT IN ('null','false','0','""') OR p_order->>'status'='completed' THEN 'delivered'
    WHEN p_order->>'status'='awaiting_deposit' THEN 'deposit'
    WHEN p_order->>'status'='awaiting_final' THEN 'final'
    WHEN p_order->>'jobState'='client_review' THEN 'review'
    WHEN p_order->>'jobState' IN ('accepted','completed') AND
      (CASE WHEN p_order->'paid'='null' THEN 0 WHEN p_order->>'paid' ~ '^[-+]?[0-9]+([.][0-9]+)?([eE][-+]?[0-9]+)?$' THEN (p_order->>'paid')::numeric END) <
      (CASE WHEN p_order->'total'='null' THEN 0 WHEN p_order->>'total' ~ '^[-+]?[0-9]+([.][0-9]+)?([eE][-+]?[0-9]+)?$' THEN (p_order->>'total')::numeric END) THEN 'final'
    WHEN p_order->>'status'='active' THEN 'production'
  END
$$;
REVOKE ALL ON FUNCTION public.workos_commercial_stage(jsonb) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.workos_record_commercial_stage(p_before jsonb,p_after jsonb,p_stamp timestamptz)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE stage text := public.workos_commercial_stage(p_after); label text;
  stamp text := to_char(p_stamp AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
BEGIN
  IF stage IS NULL OR stage IS NOT DISTINCT FROM public.workos_commercial_stage(p_before) THEN RETURN p_after; END IF;
  label := CASE stage WHEN 'delivered' THEN 'Đã giao' WHEN 'deposit' THEN 'Chờ cọc'
    WHEN 'final' THEN 'Chờ thanh toán cuối' WHEN 'review' THEN 'Chờ khách duyệt' WHEN 'production' THEN 'Đang sản xuất' END;
  RETURN p_after || jsonb_build_object('events',
    CASE WHEN jsonb_typeof(p_after->'events')='array' THEN p_after->'events' ELSE '[]'::jsonb END ||
    jsonb_build_array(jsonb_build_object('kind','commercial_stage','stage',stage,'enteredAt',stamp,
      'id','stage:'||stage||':'||stamp,'t',floor(extract(epoch from p_stamp)*1000),'actor','system','internal',true,'text','Chuyển giai đoạn: '||label)));
END $$;
REVOKE ALL ON FUNCTION public.workos_record_commercial_stage(jsonb,jsonb,timestamptz) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.workos_open_review_round(
  p_order text, p_version integer, p_stage text, p_actor text, p_submit boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o jsonb; before_order jsonb; r jsonb; rid text; stamp timestamptz := now();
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
  before_order := o;
  o := o || jsonb_build_object('version',p_version,'jobState',CASE WHEN p_stage='internal_qc' THEN 'pending_approval' ELSE 'client_review' END,'updatedAt',stamp,'events',coalesce(o->'events','[]'::jsonb) || jsonb_build_array(jsonb_build_object('id',rid||'-open','t',floor(extract(epoch from stamp)*1000),'actor','owner','actorId',p_actor,'roundId',rid,'version',p_version,'text',CASE WHEN p_stage='internal_qc' THEN 'Mở vòng QC nội bộ' ELSE 'Mở vòng duyệt khách hàng' END,'internal',p_stage='internal_qc')));
  UPDATE public.app_docs SET data=public.workos_record_commercial_stage(before_order,o,stamp),updated_at=stamp WHERE collection='orders' AND id=p_order;
  RETURN r || jsonb_build_object('id',rid);
END $$;

CREATE OR REPLACE FUNCTION public.workos_decide_review_round(
  p_round text, p_expected jsonb, p_actor text, p_decision text, p_note text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE oid text; o jsonb; before_order jsonb; r jsonb; stamp timestamptz := now(); delta integer := 0; note text := btrim(coalesce(p_note,''));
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
  before_order := o;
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
  UPDATE public.app_docs SET data=public.workos_record_commercial_stage(before_order,o,stamp),updated_at=stamp WHERE collection='orders' AND id=oid;
  RETURN r || jsonb_build_object('id',p_round);
END $$;
REVOKE ALL ON FUNCTION public.workos_open_review_round(text,integer,text,text,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.workos_decide_review_round(text,jsonb,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_open_review_round(text,integer,text,text,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.workos_decide_review_round(text,jsonb,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.workos_pay_deposit_credit(p_customer text, p_order text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o jsonb; p_id text; p jsonb; amount_due numeric; balance numeric; stamp text; tx_id text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('workos-credit:' || p_customer,0));
 SELECT data INTO o FROM public.app_docs WHERE collection='orders' AND id=p_order FOR UPDATE;
 IF o IS NULL OR o->>'customer' IS DISTINCT FROM p_customer THEN RAISE EXCEPTION 'Không tìm thấy đơn hàng.'; END IF;
 tx_id := 'credit-deposit-' || p_order;
 IF EXISTS(SELECT 1 FROM public.app_docs WHERE collection='credit-transactions' AND id=tx_id) THEN RETURN jsonb_build_object('ok',true,'paymentId',tx_id); END IF;
 IF o->>'status' IS DISTINCT FROM 'awaiting_deposit' THEN RAISE EXCEPTION 'Đơn không còn chờ đặt cọc.'; END IF;
 SELECT id, data INTO p_id, p FROM public.app_docs WHERE collection='payments' AND data->>'order'=p_order AND data->>'kind'='deposit' AND data->>'status'='pending' ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 IF p IS NULL THEN RAISE EXCEPTION 'Chưa có yêu cầu đặt cọc; mở lại báo giá.'; END IF;
 amount_due := coalesce((p->>'amount')::numeric,0);
 SELECT coalesce(sum((data->>'amount')::numeric),0) INTO balance FROM public.app_docs WHERE collection='credit-transactions' AND data->>'customer'=p_customer;
 IF amount_due <= 0 OR balance < amount_due THEN RAISE EXCEPTION 'Số dư credit không đủ.'; END IF;
 stamp := to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 UPDATE public.app_docs SET data=p||jsonb_build_object('status','paid','method','credit','paidAt',stamp,'gatewayReference','CREDIT-'||p_order,'updatedAt',stamp),updated_at=now() WHERE collection='payments' AND id=p_id;
 INSERT INTO public.app_docs(collection,id,data) VALUES('credit-transactions',tx_id,jsonb_build_object('customer',p_customer,'order',p_order,'payment',p_id,'amount',-amount_due,'text','Đặt cọc '||coalesce(o->>'code',p_order),'createdAt',stamp,'updatedAt',stamp));
 UPDATE public.app_docs SET data=public.workos_record_commercial_stage(o,o||jsonb_build_object('paid',least(coalesce((o->>'total')::numeric,0),coalesce((o->>'paid')::numeric,0)+amount_due),'status','active','updatedAt',stamp),stamp::timestamptz),updated_at=now() WHERE collection='orders' AND id=p_order;
 RETURN jsonb_build_object('ok',true,'paymentId',p_id);
END $$;
REVOKE ALL ON FUNCTION public.workos_pay_deposit_credit(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_pay_deposit_credit(text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.workos_pay_final_credit(p_customer text, p_order text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o jsonb; amount_due numeric; balance numeric; payment_id text; stamp text; payment_doc jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('workos-credit:' || p_customer,0));
 SELECT data INTO o FROM public.app_docs WHERE collection='orders' AND id=p_order FOR UPDATE;
 IF o IS NULL OR o->>'customer' IS DISTINCT FROM p_customer THEN RAISE EXCEPTION 'Không tìm thấy đơn hàng.'; END IF;
 payment_id := 'credit-final-' || p_order;
 IF EXISTS(SELECT 1 FROM public.app_docs WHERE collection='credit-transactions' AND data->>'payment'=payment_id) THEN RETURN jsonb_build_object('ok',true,'paymentId',payment_id); END IF;
 IF o->>'status' IS DISTINCT FROM 'awaiting_final' THEN RAISE EXCEPTION 'Đơn chưa đến bước thanh toán phần còn lại.'; END IF;
 amount_due := greatest(0,coalesce((o->>'total')::numeric,0)-coalesce((o->>'paid')::numeric,0));
 SELECT coalesce(sum((data->>'amount')::numeric),0) INTO balance FROM public.app_docs WHERE collection='credit-transactions' AND data->>'customer'=p_customer;
 IF amount_due <= 0 OR balance < amount_due THEN RAISE EXCEPTION 'Số dư credit không đủ hoặc đơn đã thanh toán đủ.'; END IF;
 stamp := to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 payment_doc := jsonb_build_object('reference','CREDIT-'||p_order,'customer',p_customer,'order',p_order,'kind','final','method','credit','amount',amount_due,'status','paid','paidAt',stamp,'expiresAt',stamp,'createdAt',stamp,'updatedAt',stamp);
 INSERT INTO public.app_docs(collection,id,data) VALUES('payments',payment_id,payment_doc);
 INSERT INTO public.app_docs(collection,id,data) VALUES('credit-transactions',payment_id,jsonb_build_object('customer',p_customer,'order',p_order,'payment',payment_id,'amount',-amount_due,'text','Thanh toán phần còn lại '||coalesce(o->>'code',p_order),'createdAt',stamp,'updatedAt',stamp));
 UPDATE public.app_docs SET data=data||jsonb_build_object('status','expired','updatedAt',stamp),updated_at=now() WHERE collection='payments' AND data->>'order'=p_order AND data->>'kind'='final' AND data->>'status'='pending';
 UPDATE public.app_docs SET data=public.workos_record_commercial_stage(o,o||jsonb_build_object('paid',(o->>'total')::numeric,'status','completed','jobState','completed','updatedAt',stamp),stamp::timestamptz),updated_at=now() WHERE collection='orders' AND id=p_order;
 RETURN jsonb_build_object('ok',true,'paymentId',payment_id);
END $$;
REVOKE ALL ON FUNCTION public.workos_pay_final_credit(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_pay_final_credit(text,text) TO service_role;
