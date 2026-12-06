CREATE FUNCTION public.workos_decide_guest_review(p_round text,p_expected jsonb,p_claims jsonb,p_name text,p_decision text,p_note text,p_annotations jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE order_id text := p_claims->>'order'; nonce text := p_claims->>'nonce'; expiry numeric;
  order_doc jsonb; round_doc jsonb; result jsonb; annotation jsonb; asset jsonb; position bigint;
  kind text; mime text; x numeric; y numeric; start_sec numeric; end_sec numeric; page numeric;
  stamp text; label text; comments jsonb := '[]'; comment_doc jsonb; note text := btrim(coalesce(p_note,'')); guest text := btrim(coalesce(p_name,''));
BEGIN
  IF nullif(order_id,'') IS NULL OR p_claims->>'round' IS DISTINCT FROM p_round OR nullif(nonce,'') IS NULL OR
    jsonb_typeof(p_claims->'expires') IS DISTINCT FROM 'number' OR p_decision IS NULL OR p_decision NOT IN ('approved','changes_requested') OR
    length(guest) NOT BETWEEN 1 AND 100 OR length(note)>1200 OR jsonb_typeof(p_annotations) IS DISTINCT FROM 'array' OR
    jsonb_array_length(p_annotations)>20 OR octet_length(p_annotations::text)>1500000 THEN
    RAISE EXCEPTION 'Thông tin duyệt không hợp lệ.';
  END IF;
  expiry := (p_claims->>'expires')::numeric;
  PERFORM pg_advisory_xact_lock(hashtextextended('review-order:'||order_id,0));
  SELECT data INTO order_doc FROM public.app_docs WHERE collection='orders' AND id=order_id FOR UPDATE;
  SELECT data INTO round_doc FROM public.app_docs WHERE collection='review-rounds' AND id=p_round FOR UPDATE;
  IF order_doc IS NULL OR round_doc IS NULL OR round_doc->>'order' IS DISTINCT FROM order_id OR round_doc->>'stage' IS DISTINCT FROM 'client' THEN
    RAISE EXCEPTION 'Link duyệt không hợp lệ.';
  END IF;
  IF expiry <= extract(epoch FROM clock_timestamp())*1000 THEN RAISE EXCEPTION 'Link duyệt đã hết hạn.'; END IF;
  IF round_doc#>>'{reviewLink,nonce}' IS DISTINCT FROM nonce OR round_doc#>'{reviewLink,expires}' IS DISTINCT FROM to_jsonb(expiry) OR
    round_doc#>'{reviewLink,revoked}'='true' THEN RAISE EXCEPTION 'Link duyệt đã bị thu hồi hoặc thay thế.'; END IF;
  IF round_doc->>'status' IS DISTINCT FROM 'pending' THEN
    IF round_doc->>'status'=p_decision AND round_doc->>'guestDecisionNonce'=nonce THEN RETURN round_doc||jsonb_build_object('id',p_round); END IF;
    RAISE EXCEPTION 'Vòng duyệt đã có quyết định.';
  END IF;
  IF order_doc->>'status' IS DISTINCT FROM 'active' OR order_doc->>'jobState' IS DISTINCT FROM 'client_review' OR
    order_doc->'version' IS NULL OR order_doc->'version' IS DISTINCT FROM round_doc->'version' OR
    nullif(order_doc->>'customer','') IS NULL OR round_doc IS DISTINCT FROM p_expected-'id' THEN
    RAISE EXCEPTION 'Dữ liệu vừa thay đổi. Tải lại trước khi tiếp tục.';
  END IF;
  stamp := to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  FOR annotation,position IN SELECT value,ordinality FROM jsonb_array_elements(p_annotations) WITH ORDINALITY LOOP
    kind := annotation->>'kind';
    IF jsonb_typeof(annotation->'x') IS DISTINCT FROM 'number' OR jsonb_typeof(annotation->'y') IS DISTINCT FROM 'number' OR
      coalesce(length(btrim(annotation->>'text')),0) NOT BETWEEN 1 AND 1200 OR kind IS NULL OR kind NOT IN ('pin','region','timecode') THEN
      RAISE EXCEPTION 'Vị trí hoặc góp ý không hợp lệ.';
    END IF;
    x := (annotation->>'x')::numeric; y := (annotation->>'y')::numeric;
    IF x NOT BETWEEN 0 AND 100 OR y NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Vị trí góp ý không hợp lệ.'; END IF;
    SELECT data INTO asset FROM public.app_docs WHERE collection='order-assets' AND id=annotation->>'assetId' FOR SHARE;
    mime := asset->>'mimeType';
    IF asset IS NULL OR asset->>'order' IS DISTINCT FROM order_id OR asset->'version' IS DISTINCT FROM round_doc->'version' OR
      asset->>'kind' IS DISTINCT FROM 'preview' OR mime IS NULL OR mime NOT IN ('image/png','image/jpeg','image/webp','video/mp4','application/pdf') THEN
      RAISE EXCEPTION 'Tệp không thuộc bản nháp đang duyệt.';
    END IF;
    IF kind='timecode' THEN
      IF mime<>'video/mp4' OR jsonb_typeof(annotation->'timeSec') IS DISTINCT FROM 'number' OR
        (annotation ? 'endSec' AND jsonb_typeof(annotation->'endSec') IS DISTINCT FROM 'number') THEN RAISE EXCEPTION 'Mốc thời gian không hợp lệ.'; END IF;
      start_sec := (annotation->>'timeSec')::numeric; end_sec := (annotation->>'endSec')::numeric;
      IF start_sec<0 OR end_sec<start_sec OR (jsonb_typeof(asset->'durationSec')='number' AND greatest(start_sec,end_sec)>(asset->>'durationSec')::numeric) THEN
        RAISE EXCEPTION 'Mốc thời gian không hợp lệ.';
      END IF;
    ELSIF mime='video/mp4' OR annotation ? 'timeSec' OR annotation ? 'endSec' THEN RAISE EXCEPTION 'Mốc thời gian không hợp lệ.';
    END IF;
    IF kind='region' AND (jsonb_typeof(annotation#>'{region,width}') IS DISTINCT FROM 'number' OR jsonb_typeof(annotation#>'{region,height}') IS DISTINCT FROM 'number' OR
      (annotation#>>'{region,width}')::numeric<=0 OR (annotation#>>'{region,width}')::numeric>100-x OR
      (annotation#>>'{region,height}')::numeric<=0 OR (annotation#>>'{region,height}')::numeric>100-y) THEN RAISE EXCEPTION 'Vùng góp ý không hợp lệ.';
    END IF;
    label := coalesce(asset->>'label','Bản nháp');
    IF annotation ? 'page' THEN
      IF mime<>'application/pdf' OR jsonb_typeof(annotation->'page') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Trang PDF không hợp lệ.'; END IF;
      page := (annotation->>'page')::numeric;
      IF page NOT BETWEEN 1 AND 10000 OR page<>trunc(page) THEN RAISE EXCEPTION 'Trang PDF không hợp lệ.'; END IF;
      label := label||' · trang '||page::integer;
    END IF;
    comments := comments||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id','review-guest-'||p_round||'-'||position,'order',order_id,'round',p_round,'version',round_doc->'version','customer',order_doc->>'customer',
        'authorRole','client','kind',kind,'assetId',annotation->>'assetId','assetKey','0','assetLabel',label,
        'viewport',coalesce(annotation#>>'{region,proof,preset}','desktop'),'x',x,'y',y,'timeSec',annotation->'timeSec','endSec',annotation->'endSec',
        'page',annotation->'page','region',coalesce(annotation->'region','{}')||jsonb_build_object('metadata',jsonb_build_object('source','guest','guestName',guest)),
        'text',guest||': '||(annotation->>'text'),'status','open','replies','[]'::jsonb,'createdAt',stamp,'updatedAt',stamp)));
  END LOOP;
  FOR comment_doc IN SELECT value FROM jsonb_array_elements(comments) LOOP
    INSERT INTO public.app_docs(collection,id,data) VALUES ('review-comments',comment_doc->>'id',comment_doc-'id');
  END LOOP;
  result := public.workos_decide_review_round(p_round,p_expected,order_doc->>'customer',p_decision,
    guest||' · qua link duyệt'||CASE WHEN note='' THEN '' ELSE E'\n'||note END);
  result := result||jsonb_build_object('guestDecisionNonce',nonce);
  UPDATE public.app_docs SET data=result-'id' WHERE collection='review-rounds' AND id=p_round;
  IF expiry <= extract(epoch FROM clock_timestamp())*1000 THEN RAISE EXCEPTION 'Link duyệt đã hết hạn.'; END IF;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.workos_decide_guest_review(text,jsonb,jsonb,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_decide_guest_review(text,jsonb,jsonb,text,text,text,jsonb) TO service_role;
