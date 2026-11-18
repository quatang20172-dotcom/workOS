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
 UPDATE public.app_docs SET data=o||jsonb_build_object('paid',(o->>'total')::numeric,'status','completed','jobState','completed','updatedAt',stamp),updated_at=now() WHERE collection='orders' AND id=p_order;
 RETURN jsonb_build_object('ok',true,'paymentId',payment_id);
END $$;
REVOKE ALL ON FUNCTION public.workos_pay_final_credit(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_pay_final_credit(text,text) TO service_role;