CREATE OR REPLACE FUNCTION public.workos_compare_document(p_collection text, p_id text, p_expected jsonb, p_next jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ BEGIN IF p_collection NOT IN ('partner-offers','agent-configs','runtime-configs','agent-runs','sales-workspaces','work-requests','agent-tool-grants','agent-skills','mcp-connections','tool-calls','sales-invoices') THEN RAISE EXCEPTION 'Unsupported collection'; END IF; UPDATE public.app_docs SET data=p_next-'id',updated_at=now() WHERE collection=p_collection AND id=p_id AND data=p_expected-'id'; RETURN FOUND; END $$;
REVOKE ALL ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.workos_admit_agent_run(p_run jsonb,p_task text DEFAULT NULL,p_expected jsonb DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a jsonb; r jsonb; used_runs integer; used_tokens numeric; active_key text; t jsonb;
BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended('workos-agent-admission',0));
SELECT data INTO a FROM public.app_docs WHERE collection='agent-configs' AND id=p_run->>'agent';
SELECT data INTO r FROM public.app_docs WHERE collection='runtime-configs' AND id=a->>'runtime';
IF a IS NULL OR r IS NULL OR coalesce((a->>'enabled')::boolean,false)=false OR r->>'status'<>'connected' THEN RAISE EXCEPTION 'Agent hoặc runtime chưa sẵn sàng.'; END IF;
active_key:=p_run->>'remoteKey';
IF EXISTS(SELECT 1 FROM public.app_docs WHERE collection='agent-runs' AND data->>'status'='running' AND (data->>'agent'=p_run->>'agent' OR (active_key IS NOT NULL AND data->>'remoteKey'=active_key))) THEN RAISE EXCEPTION 'Agent đang có lượt chạy.'; END IF;
SELECT count(*),coalesce(sum(coalesce((data#>>'{usage,totalTokens}')::numeric,(data->>'tokens')::numeric,0)),0) INTO used_runs,used_tokens FROM public.app_docs WHERE collection='agent-runs' AND data->>'agent'=p_run->>'agent' AND data->>'status'<>'canceled' AND (data->>'createdAt')::timestamptz>=date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
IF coalesce((a->>'monthlyRunLimit')::integer,0)>0 AND used_runs>=(a->>'monthlyRunLimit')::integer THEN RAISE EXCEPTION 'Agent đã hết hạn mức lượt chạy tháng này.'; END IF;
IF coalesce((a->>'monthlyTokenLimit')::numeric,0)>0 AND used_tokens>=(a->>'monthlyTokenLimit')::numeric THEN RAISE EXCEPTION 'Agent đã hết hạn mức token tháng này.'; END IF;
IF p_task IS NOT NULL THEN
SELECT data INTO t FROM public.app_docs WHERE collection='work-requests' AND id=p_task FOR UPDATE;
IF t IS NULL OR t IS DISTINCT FROM p_expected-'id' OR t->>'status' NOT IN ('assigned','revision','failed') OR t->>'agent'<>p_run->>'agent' THEN RAISE EXCEPTION 'Công việc vừa thay đổi. Tải lại trước khi chạy.'; END IF;
UPDATE public.app_docs SET data=t||jsonb_build_object('status','running','run',p_run->>'id','updatedAt',p_run->>'createdAt'),updated_at=now() WHERE collection='work-requests' AND id=p_task;
END IF;
INSERT INTO public.app_docs(collection,id,data) VALUES('agent-runs',p_run->>'id',p_run-'id'); RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.workos_admit_agent_run(jsonb,text,jsonb) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.workos_admit_agent_run(jsonb,text,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.workos_deliver_work(p_id text,p_expected jsonb,p_actor text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t jsonb; stamp text;
BEGIN SELECT data INTO t FROM public.app_docs WHERE collection='work-requests' AND id=p_id FOR UPDATE;
IF t IS NULL OR t IS DISTINCT FROM p_expected-'id' OR t->>'status'<>'approved' OR length(coalesce(t->>'output',''))=0 THEN RETURN false; END IF;
stamp:=to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
INSERT INTO public.app_docs(collection,id,data) VALUES('messages','work-delivery-'||p_id,jsonb_build_object('conversation',t->>'conversation','customer',t->>'customer','sender','owner','text','Bàn giao: '||(t->>'title')||E'\n\n'||(t->>'output'),'createdAt',stamp,'updatedAt',stamp));
UPDATE public.app_docs SET data=t||jsonb_build_object('status','delivered','deliveredBy',p_actor,'deliveredAt',stamp,'updatedAt',stamp),updated_at=now() WHERE collection='work-requests' AND id=p_id;
RETURN true; END $$;
REVOKE ALL ON FUNCTION public.workos_deliver_work(text,jsonb,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.workos_deliver_work(text,jsonb,text) TO service_role;