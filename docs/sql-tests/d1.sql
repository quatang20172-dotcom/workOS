\set ON_ERROR_STOP on
-- Use a disposable PostgreSQL database with the WorkOS migrations and roles installed.
-- Default: psql -X "$DATABASE_URL" -f docs/sql-tests/d1.sql
-- Two sessions (fresh scratch DB): run with -v d1_setup=1; then launch -v d1_a=1
-- and, once A prints "start B now", launch -v d1_b=1 before A's sleep ends.
-- Verify with -v d1_verify=1. The concurrent fixtures commit; discard the database.
-- To test expiry and revocation separately, see the default transactional cases below.

CREATE FUNCTION pg_temp.assert(ok boolean, description text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'D1 assertion: %',description; END IF; END $$;
CREATE FUNCTION pg_temp.send(draft text, body text, extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.workos_atomic_chat_send('d1-customer','d1-customer','client',jsonb_build_object(
    'draftId',draft,'messageId',encode(sha256(convert_to(array_to_json(ARRAY['d1-customer','d1-customer','client',draft])::text,'UTF8')),'hex'),
    'conversationId',repeat('a',64),'text',body)||extra)
$$;
CREATE FUNCTION pg_temp.setting(section text, setting_key text, previous jsonb, desired jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_array(jsonb_build_object('section',section,'expected',jsonb_build_object(setting_key,previous),
    'patch',jsonb_build_object(setting_key,desired),'audit',jsonb_build_object('id','d1-'||setting_key,'actor','d1-admin','section',section)))
$$;
CREATE FUNCTION pg_temp.guest(round_id text, decision text, annotations jsonb DEFAULT '[]') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.workos_decide_guest_review(round_id,data||jsonb_build_object('id',round_id),jsonb_build_object(
    'order',data->>'order','round',round_id,'nonce','d1-link','expires',data#>'{reviewLink,expires}'),'Guest',decision,'Note',annotations)
  FROM public.app_docs WHERE collection='review-rounds' AND id=round_id
$$;

\if :{?d1_setup}
  BEGIN;
  INSERT INTO public.app_docs(collection,id,data) VALUES
    ('users','d1-customer','{"role":"customer","active":true}'),
    ('orders','d1-concurrent-order','{"customer":"d1-customer","version":1,"status":"active","jobState":"client_review","includedRevisions":1,"total":100,"paid":50}'),
    ('review-rounds','d1-concurrent-round',jsonb_build_object('order','d1-concurrent-order','version',1,'status','pending','stage','client','reviewLink',jsonb_build_object('nonce','d1-link','expires',floor(extract(epoch from clock_timestamp()+interval '1 hour')*1000))));
  COMMIT;
\elif :{?d1_a}
  BEGIN;
  SELECT pg_temp.send('concurrent','A');
  SELECT pg_temp.setting('bao-gia','depositPct','null','61') AS changes \gset
  SELECT public.workos_settings_cas(:'changes');
  SELECT pg_temp.guest('d1-concurrent-round','changes_requested');
  \echo start B now
  SELECT pg_sleep(20);
  COMMIT;
\elif :{?d1_b}
  BEGIN;
  SET LOCAL statement_timeout='40s';
  SELECT pg_temp.assert(pg_temp.send('concurrent','B')#>>'{message,text}'='A','concurrent chat returns the winning send');
  DO $$ BEGIN
    BEGIN
      PERFORM public.workos_settings_cas(pg_temp.setting('bao-gia','depositPct','null','62'));
      RAISE EXCEPTION 'stale settings unexpectedly committed';
    EXCEPTION WHEN serialization_failure THEN NULL;
    END;
  END $$;
  SELECT public.workos_settings_cas(pg_temp.setting('bao-mat','sessionMinutes','null','481'));
  SELECT pg_temp.assert(pg_temp.guest('d1-concurrent-round','changes_requested')->>'status'='changes_requested','concurrent guest retry');
  COMMIT;
\elif :{?d1_verify}
  SELECT pg_temp.assert((SELECT count(*)=1 FROM public.app_docs WHERE collection='messages' AND data->>'customer'='d1-customer'),'one concurrent message');
  SELECT pg_temp.assert((SELECT data @> '{"depositPct":61,"sessionMinutes":481}' AND jsonb_array_length(data->'settingsAudit')=2 FROM public.app_globals WHERE slug='studio-settings'),'concurrent settings isolated');
  SELECT pg_temp.assert((SELECT data->'usedRevisions'='1' FROM public.app_docs WHERE collection='orders' AND id='d1-concurrent-order'),'one concurrent revision');
\else
BEGIN;
SELECT pg_temp.assert(NOT has_function_privilege('anon','public.workos_atomic_chat_send(text,text,text,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.workos_settings_cas(jsonb)','EXECUTE')
  AND NOT has_function_privilege('anon','public.workos_decide_guest_review(text,jsonb,jsonb,text,text,text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.workos_decide_guest_review(text,jsonb,jsonb,text,text,text,jsonb)','EXECUTE'),'service-only grants');
INSERT INTO public.app_docs(collection,id,data) VALUES
  ('users','d1-customer','{"role":"customer","active":true}'),
  ('services','d1-service','{"active":true}'),
  ('orders','d1-order','{"customer":"d1-customer","version":1,"status":"awaiting_deposit","jobState":"queued","includedRevisions":2,"total":100,"paid":0,"events":[{"id":"legacy"}]}'),
  ('payments','d1-deposit','{"customer":"d1-customer","order":"d1-order","kind":"deposit","amount":50,"status":"pending"}'),
  ('credit-transactions','d1-topup','{"customer":"d1-customer","amount":200}'),
  ('order-assets','d1-preview','{"order":"d1-order","version":1,"kind":"preview","mimeType":"video/mp4","durationSec":12,"label":"Preview"}');

DO $$
DECLARE settings jsonb; sent jsonb; replay jsonb; quote jsonb; outbox jsonb; draft text := 'd1-quote'; quote_id text := repeat('b',64);
  retained jsonb; round_doc jsonb; guest_round jsonb; claims jsonb; mid text; quote_code text := 'BG-CHAT-0123456789ABCDEF01234567';
BEGIN
  FOR attempt IN 1..2 LOOP
    PERFORM public.workos_pay_deposit_credit('d1-customer','d1-order');
  END LOOP;
  round_doc := public.workos_open_review_round('d1-order',1,'internal_qc','d1-admin');
  PERFORM public.workos_decide_review_round(round_doc->>'id',round_doc,'d1-admin','approved','');
  round_doc := public.workos_open_review_round('d1-order',1,'client','d1-admin');
  PERFORM public.workos_open_review_round('d1-order',1,'client','d1-admin');
  PERFORM public.workos_set_review_due(round_doc->>'id','d1-admin',now()+interval '1 day');
  SELECT data INTO guest_round FROM public.app_docs WHERE collection='review-rounds' AND id=round_doc->>'id';
  guest_round := guest_round||jsonb_build_object('reviewLink',jsonb_build_object('nonce','d1-link','expires',floor(extract(epoch from clock_timestamp()+interval '1 day')*1000)));
  UPDATE public.app_docs SET data=guest_round WHERE collection='review-rounds' AND id=round_doc->>'id';
  claims := jsonb_build_object('order','d1-order','round',round_doc->>'id','nonce','d1-link','expires',guest_round#>'{reviewLink,expires}');
  BEGIN
    PERFORM public.workos_decide_guest_review(round_doc->>'id',guest_round,claims,'Guest','approved','',
      '[{"assetId":"d1-preview","kind":"timecode","timeSec":0,"x":25,"y":30,"text":"valid"},{"assetId":"d1-preview","kind":"timecode","timeSec":13,"x":0,"y":0,"text":"invalid"}]');
    RAISE EXCEPTION 'invalid annotation unexpectedly committed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'Mốc thời gian không hợp lệ.' THEN RAISE; END IF;
  END;
  PERFORM pg_temp.assert(NOT EXISTS (SELECT FROM public.app_docs WHERE collection='review-comments' AND data->>'order'='d1-order'),'invalid later annotation publishes no comments');
  BEGIN
    UPDATE public.app_docs SET data=jsonb_set(data,'{reviewLink}','null') WHERE collection='review-rounds' AND id=round_doc->>'id';
    PERFORM public.workos_decide_guest_review(round_doc->>'id',guest_round,claims,'Guest','approved','','[]');
    RAISE EXCEPTION 'revoked link unexpectedly accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'Link duyệt đã bị thu hồi hoặc thay thế.' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.workos_decide_guest_review(round_doc->>'id',guest_round,claims||'{"expires":0}', 'Guest','approved','','[]');
    RAISE EXCEPTION 'expired link unexpectedly accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'Link duyệt đã hết hạn.' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.app_docs(collection,id,data) VALUES ('payments','review-final-'||(round_doc->>'id'),'{}');
    PERFORM pg_temp.guest(round_doc->>'id','approved','[{"assetId":"d1-preview","kind":"timecode","timeSec":0,"x":25,"y":30,"text":"valid"}]');
    RAISE EXCEPTION 'duplicate payment intent unexpectedly committed';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  PERFORM pg_temp.assert(NOT EXISTS (SELECT FROM public.app_docs WHERE collection='review-comments' AND data->>'order'='d1-order'),'failed decision rolls back staged annotation');
  PERFORM pg_temp.assert((SELECT data->>'status'='pending' FROM public.app_docs WHERE collection='review-rounds' AND id=round_doc->>'id'),'failed decision leaves round pending');
  PERFORM pg_temp.guest(round_doc->>'id','approved','[{"assetId":"d1-preview","kind":"timecode","timeSec":0,"endSec":12,"x":25,"y":30,"text":"valid"}]');
  PERFORM pg_temp.guest(round_doc->>'id','approved');
  PERFORM pg_temp.assert((SELECT count(*)=1 AND min(data->>'timeSec')='0' FROM public.app_docs WHERE collection='review-comments' AND data->>'order'='d1-order'),'guest stores one timecode, including zero');
  PERFORM public.workos_pay_final_credit('d1-customer','d1-order');
  PERFORM public.workos_pay_final_credit('d1-customer','d1-order');
  SELECT jsonb_agg(event->'stage' ORDER BY idx) INTO retained FROM public.app_docs,
    jsonb_array_elements(data->'events') WITH ORDINALITY AS history(event,idx)
    WHERE collection='orders' AND id='d1-order' AND event->>'kind'='commercial_stage';
  PERFORM pg_temp.assert(retained='["production","review","final","delivered"]','stage history is real, ordered and not duplicated');
  PERFORM pg_temp.assert((SELECT data->'events' @> '[{"id":"legacy"}]' FROM public.app_docs WHERE collection='orders' AND id='d1-order'),'legacy order events preserved');

  quote := jsonb_build_object('id',quote_id,'code',quote_code,'customer','d1-customer','service','d1-service','status','sent');
  outbox := jsonb_build_array(jsonb_build_object('id',repeat('c',48),'job','quote:'||quote_id,'recipient','d1-customer','event','quote_sent'));
  BEGIN
    PERFORM pg_temp.send(draft,'rollback',jsonb_build_object('quote',quote,'quoteCode',quote_code,'outbox',outbox||jsonb_build_array('{}'::jsonb)));
    RAISE EXCEPTION 'invalid outbox unexpectedly committed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'Sự kiện thông báo không hợp lệ.' THEN RAISE; END IF;
  END;
  PERFORM pg_temp.assert(NOT EXISTS (SELECT FROM public.app_docs WHERE id IN (repeat('a',64),quote_id,repeat('c',48))),'chat rolls back conversation, quote and earlier outbox event');
  mid := encode(sha256(convert_to(array_to_json(ARRAY['d1-customer','d1-customer','assistant',draft])::text,'UTF8')),'hex');
  sent := pg_temp.send(draft,'commit',jsonb_build_object('quote',quote,'quoteCode',quote_code,'outbox',outbox,'assistantText','reply','assistantId',mid));
  replay := pg_temp.send(draft,'changed');
  PERFORM pg_temp.assert(sent=replay AND sent#>>'{message,text}'='commit','chat returns original result after lost response');
  PERFORM pg_temp.assert((SELECT count(*)=2 FROM public.app_docs WHERE collection='messages' AND data->>'customer'='d1-customer'),'two messages total');
  PERFORM pg_temp.assert((SELECT count(*)=1 FROM public.app_docs WHERE collection='notification-outbox' AND data->>'job'='quote:'||quote_id),'one quote event');

  settings := pg_temp.setting('bao-gia','depositPct','null','55');
  PERFORM public.workos_settings_cas(settings);
  PERFORM public.workos_settings_cas(settings);
  BEGIN
    PERFORM public.workos_settings_cas(pg_temp.setting('bao-mat','sessionMinutes','null','481')||
      (pg_temp.setting('bao-gia','depositPct','55','60') #- '{0,audit}'));
    RAISE EXCEPTION 'invalid audit unexpectedly committed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'Thiếu nhật ký cài đặt.' THEN RAISE; END IF;
  END;
  PERFORM pg_temp.assert((SELECT data->'depositPct'='55' AND NOT (data ? 'sessionMinutes') AND jsonb_array_length(data->'settingsAudit')=1 FROM public.app_globals WHERE slug='studio-settings'),'settings and audit are atomic and replay-safe');
END $$;
ROLLBACK;
\endif
