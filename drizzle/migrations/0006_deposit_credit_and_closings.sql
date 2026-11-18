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
 UPDATE public.app_docs SET data=o||jsonb_build_object('paid',least(coalesce((o->>'total')::numeric,0),coalesce((o->>'paid')::numeric,0)+amount_due),'status','active','updatedAt',stamp),updated_at=now() WHERE collection='orders' AND id=p_order;
 RETURN jsonb_build_object('ok',true,'paymentId',p_id);
END $$;
REVOKE ALL ON FUNCTION public.workos_pay_deposit_credit(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_pay_deposit_credit(text,text) TO service_role;