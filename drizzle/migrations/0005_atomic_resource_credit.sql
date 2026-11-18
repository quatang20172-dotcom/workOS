CREATE OR REPLACE FUNCTION public.workos_spend_resource_credit(p_customer text, p_purchase text, p_payment text, p_amount numeric, p_text text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE balance numeric; tx_id text; stamp text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('workos-credit:' || p_customer,0));
 tx_id := 'credit-resource-' || p_purchase;
 IF EXISTS(SELECT 1 FROM public.app_docs WHERE collection='credit-transactions' AND id=tx_id) THEN RETURN jsonb_build_object('ok',true,'id',tx_id); END IF;
 IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Số tiền không hợp lệ.'; END IF;
 SELECT coalesce(sum((data->>'amount')::numeric),0) INTO balance FROM public.app_docs WHERE collection='credit-transactions' AND data->>'customer'=p_customer;
 IF balance < p_amount THEN RAISE EXCEPTION 'Số dư credit không đủ.'; END IF;
 stamp := to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 INSERT INTO public.app_docs(collection,id,data) VALUES('credit-transactions',tx_id,jsonb_build_object('customer',p_customer,'resourcePurchase',p_purchase,'payment',p_payment,'amount',-p_amount,'text',p_text,'createdAt',stamp,'updatedAt',stamp));
 RETURN jsonb_build_object('ok',true,'id',tx_id);
END $$;
REVOKE ALL ON FUNCTION public.workos_spend_resource_credit(text,text,text,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workos_spend_resource_credit(text,text,text,numeric,text) TO service_role;