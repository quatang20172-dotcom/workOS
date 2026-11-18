CREATE OR REPLACE FUNCTION public.workos_compare_document(p_collection text, p_id text, p_expected jsonb, p_next jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF p_collection NOT IN ('partner-offers','agent-configs','runtime-configs','agent-runs') THEN RAISE EXCEPTION 'Unsupported collection'; END IF;
 UPDATE public.app_docs SET data = p_next - 'id', updated_at = now() WHERE collection = p_collection AND id = p_id AND data = p_expected - 'id';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) TO service_role;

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
 UPDATE public.app_docs SET data=o||jsonb_build_object('paid',(o->>'total')::numeric,'status','completed','jobState','completed','updatedAt',stamp),updated_at=now() WHERE collection='orders' AND id=p_order;
 RETURN jsonb_build_object('ok',true,'paymentId',payment_id);
END $$;
REVOKE ALL ON FUNCTION public.workos_pay_final_credit(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_pay_final_credit(text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.workos_claim_public_chat(p_shop text, p_conversation text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE key text; d jsonb; count_used integer; tick numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('workos-public-chat:'||p_shop,0));
 key := 'shop-budget-'||p_shop||'-'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD');
 tick := extract(epoch from clock_timestamp())*1000;
 SELECT data INTO d FROM public.app_docs WHERE collection='ai-access-state' AND id=key;
 count_used:=coalesce((d->>'count')::integer,0);
 IF count_used >= 100 OR tick-coalesce((d->>'lastAt')::numeric,0) < 1500 THEN RETURN false; END IF;
 INSERT INTO public.app_docs(collection,id,data) VALUES('ai-access-state',key,jsonb_build_object('count',count_used+1,'lastAt',tick,'conversation',p_conversation)) ON CONFLICT(collection,id) DO UPDATE SET data=excluded.data,updated_at=now();
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.workos_claim_public_chat(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_claim_public_chat(text,text) TO service_role;