CREATE FUNCTION public.workos_atomic_chat_send(p_customer text,p_actor text,p_sender text,p_send jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE profile jsonb; conversation jsonb; cid text; saved jsonb; reply jsonb;
  draft text := p_send->>'draftId'; mid text := p_send->>'messageId'; aid text := p_send->>'assistantId';
  q jsonb := p_send->'quote'; qid text; quote_code text := p_send->>'quoteCode'; outbox jsonb;
  stamp text; metadata jsonb;
BEGIN
  IF nullif(p_customer,'') IS NULL OR nullif(p_actor,'') IS NULL OR p_sender IS NULL OR p_sender NOT IN ('client','owner') OR
    mid IS NULL OR mid !~ '^[0-9a-f]{64}$' OR (draft IS NOT NULL AND draft !~ '^[A-Za-z0-9_-]{1,80}$') THEN
    RAISE EXCEPTION 'Thông tin gửi tin nhắn không hợp lệ.';
  END IF;
  IF draft IS NOT NULL AND (mid <> encode(sha256(convert_to(array_to_json(ARRAY[p_customer,p_actor,p_sender,draft])::text,'UTF8')),'hex') OR
    (aid IS NOT NULL AND aid <> encode(sha256(convert_to(array_to_json(ARRAY[p_customer,p_actor,'assistant',draft])::text,'UTF8')),'hex'))) THEN
    RAISE EXCEPTION 'Mã gửi tin nhắn không hợp lệ.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('workos-chat:'||p_customer,0));
  SELECT data INTO profile FROM public.app_docs WHERE collection='users' AND id=p_actor FOR SHARE;
  IF profile IS NULL OR profile->'active'='false' OR (p_sender='client' AND (p_actor<>p_customer OR profile->>'role' IS DISTINCT FROM 'customer')) OR
    (p_sender='owner' AND NOT coalesce(profile->>'role'='admin' OR
      (profile->>'role' IN ('manager','specialist','finance') AND CASE WHEN jsonb_typeof(profile->'permissions')='array'
        THEN profile->'permissions' ? 'conversations.manage' ELSE profile->>'role' IN ('manager','specialist') END),false)) THEN
    RAISE EXCEPTION 'Bạn không có quyền gửi tin nhắn.';
  END IF;
  SELECT data INTO saved FROM public.app_docs WHERE collection='messages' AND id=mid;
  IF saved IS NOT NULL THEN
    IF saved->>'customer' IS DISTINCT FROM p_customer OR saved->>'sender' IS DISTINCT FROM p_sender OR
      saved#>>'{metadata,actor}' IS DISTINCT FROM p_actor OR saved#>>'{metadata,clientMessageId}' IS DISTINCT FROM draft THEN
      RAISE EXCEPTION 'Mã gửi tin nhắn không hợp lệ.';
    END IF;
    RETURN jsonb_strip_nulls(jsonb_build_object('ok',true,'message',jsonb_build_object('id',mid,'text',saved->>'text'),
      'quoteCode',saved#>>'{metadata,quoteCode}','assistantId',saved#>>'{metadata,assistantId}'));
  END IF;
  IF coalesce(length(btrim(p_send->>'text')),0) NOT BETWEEN 1 AND 4000 OR
    (aid IS NOT NULL AND (p_sender<>'client' OR aid !~ '^[0-9a-f]{64}$' OR coalesce(length(btrim(p_send->>'assistantText')),0) NOT BETWEEN 1 AND 4000)) THEN
    RAISE EXCEPTION 'Nội dung tin nhắn không hợp lệ.';
  END IF;
  IF aid IS NOT NULL THEN
    SELECT data INTO reply FROM public.app_docs WHERE collection='messages' AND id=aid;
    IF reply IS NOT NULL AND (reply->>'customer' IS DISTINCT FROM p_customer OR reply->>'sender' IS DISTINCT FROM 'assistant' OR
      reply#>>'{metadata,actor}' IS DISTINCT FROM p_actor OR reply#>>'{metadata,clientMessageId}' IS DISTINCT FROM draft) THEN
      RAISE EXCEPTION 'Mã gửi tin nhắn không hợp lệ.';
    END IF;
  END IF;
  SELECT id,data INTO cid,conversation FROM public.app_docs WHERE collection='conversations' AND data->>'customer'=p_customer
    AND (reply IS NULL OR id=reply->>'conversation')
    ORDER BY data->>'lastMessageAt' DESC NULLS LAST, id LIMIT 1 FOR UPDATE;
  stamp := to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  IF cid IS NULL THEN
    IF p_sender='owner' THEN RETURN jsonb_build_object('ok',false,'error','Không tìm thấy cuộc trò chuyện.'); END IF;
    IF reply IS NOT NULL THEN RAISE EXCEPTION 'Không tìm thấy cuộc trò chuyện.'; END IF;
    cid := p_send->>'conversationId';
    IF cid IS NULL OR cid !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Cuộc trò chuyện không hợp lệ.'; END IF;
    conversation := jsonb_build_object('customer',p_customer,'subject','Tư vấn dịch vụ','takeover',false,'createdAt',stamp);
    INSERT INTO public.app_docs(collection,id,data) VALUES ('conversations',cid,conversation);
  END IF;
  IF q IS NOT NULL THEN
    IF p_sender<>'client' OR jsonb_typeof(q) IS DISTINCT FROM 'object' OR q->>'customer' IS DISTINCT FROM p_customer OR
      q->>'code' IS DISTINCT FROM quote_code OR quote_code IS NULL OR quote_code !~ '^BG-CHAT-[0-9A-F]{24}$' OR
      q->>'id' IS NULL OR (q->>'id') !~ '^[0-9a-f]{64}$' OR q->>'status' IS DISTINCT FROM 'sent' THEN
      RAISE EXCEPTION 'Báo giá không hợp lệ.';
    END IF;
    PERFORM 1 FROM public.app_docs WHERE collection='services' AND id=q->>'service' AND data->'active'='true' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Dịch vụ không còn hoạt động.'; END IF;
    IF EXISTS (SELECT 1 FROM public.app_docs WHERE collection='quotes' AND data->>'code'=quote_code) THEN
      RAISE EXCEPTION 'Mã báo giá đã được sử dụng.';
    END IF;
    INSERT INTO public.app_docs(collection,id,data) VALUES ('quotes',q->>'id',(q-'id')||jsonb_build_object('createdAt',stamp,'updatedAt',stamp));
  END IF;
  IF quote_code IS NOT NULL THEN
    SELECT id INTO qid FROM public.app_docs WHERE collection='quotes' AND data->>'customer'=p_customer AND data->>'code'=quote_code ORDER BY id LIMIT 1;
  END IF;
  IF q IS NOT NULL AND qid IS NULL THEN RAISE EXCEPTION 'Không tìm thấy báo giá.'; END IF;
  FOR outbox IN SELECT value FROM jsonb_array_elements(coalesce(p_send->'outbox','[]'::jsonb)) LOOP
    IF p_sender<>'client' OR qid IS NULL OR outbox->>'recipient' IS DISTINCT FROM p_customer OR
      outbox->>'job' IS DISTINCT FROM 'quote:'||qid OR outbox->>'event' IS DISTINCT FROM 'quote_sent' OR
      NOT coalesce(outbox->>'id' ~ '^[0-9a-f]{48}$',false) THEN RAISE EXCEPTION 'Sự kiện thông báo không hợp lệ.'; END IF;
    INSERT INTO public.app_docs(collection,id,data) VALUES ('notification-outbox',outbox->>'id',outbox)
      ON CONFLICT (collection,id) DO NOTHING;
  END LOOP;
  metadata := jsonb_strip_nulls(jsonb_build_object('actor',p_actor,'clientMessageId',draft));
  IF aid IS NOT NULL AND reply IS NULL THEN
    INSERT INTO public.app_docs(collection,id,data) VALUES ('messages',aid,jsonb_strip_nulls(jsonb_build_object(
      'conversation',cid,'customer',p_customer,'sender','assistant','text',p_send->>'assistantText','quote',qid,
      'resources',p_send->'resources','metadata',metadata,'createdAt',to_char((stamp::timestamptz+interval '1 ms') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'updatedAt',stamp)));
  END IF;
  INSERT INTO public.app_docs(collection,id,data) VALUES ('messages',mid,jsonb_strip_nulls(jsonb_build_object(
    'conversation',cid,'customer',p_customer,'sender',p_sender,'text',p_send->>'text','quote',CASE WHEN p_sender='owner' THEN qid END,
    'metadata',metadata||jsonb_strip_nulls(jsonb_build_object('quoteCode',CASE WHEN p_sender='client' THEN quote_code END,'assistantId',aid)),
    'createdAt',CASE WHEN reply IS NOT NULL THEN to_char(((reply->>'createdAt')::timestamptz-interval '1 ms') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') ELSE stamp END,'updatedAt',stamp)));
  UPDATE public.app_docs SET data=conversation||jsonb_build_object('lastMessageAt',greatest(conversation->>'lastMessageAt',stamp),'updatedAt',stamp)||
    CASE WHEN p_sender='owner' THEN '{"takeover":true}'::jsonb ELSE jsonb_build_object('handoff',coalesce(p_send->'handoff'='true',false)) END,
    updated_at=now() WHERE collection='conversations' AND id=cid;
  RETURN jsonb_strip_nulls(jsonb_build_object('ok',true,'message',jsonb_build_object('id',mid,'text',p_send->>'text'),
    'quoteCode',CASE WHEN p_sender='client' THEN quote_code END,'assistantId',aid));
END $$;
REVOKE ALL ON FUNCTION public.workos_atomic_chat_send(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_atomic_chat_send(text,text,text,jsonb) TO service_role;
