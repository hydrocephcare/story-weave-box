-- Make browser/account identity linking and online presence reliable without storing reading paths or referrers.
-- Page paths and referrers remain intentionally aggregate-only; device is limited to phone/tablet/desktop.
CREATE OR REPLACE FUNCTION public.track_visit(
  p_visitor text, p_path text, p_device text DEFAULT NULL::text,
  p_ref text DEFAULT NULL::text, p_beat boolean DEFAULT false
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  uid uuid := (SELECT auth.uid());
  admin_user boolean := coalesce(public.has_role((SELECT auth.uid()), 'admin'), false);
  who text;
  recent integer;
  kind text := left(split_part(coalesce(p_device, ''), '~', 1), 20);
  today_local date := (now() AT TIME ZONE 'Africa/Nairobi')::date;
BEGIN
  IF p_visitor IS NULL OR length(p_visitor) < 8 OR length(p_visitor) > 64 THEN RETURN; END IF;
  IF uid IS NOT NULL THEN
    who := 'u-' || substr(md5(uid::text || '|ompath'), 1, 24);
    INSERT INTO public.site_visitor_owner AS vo (visitor, owner, seen, user_id)
    VALUES (p_visitor, who, now(), uid)
    ON CONFLICT (visitor) DO UPDATE
      SET owner = excluded.owner, seen = now(), user_id = excluded.user_id;
    DELETE FROM public.site_presence WHERE visitor = p_visitor AND visitor <> who;
  ELSE
    SELECT vo.owner INTO who FROM public.site_visitor_owner AS vo WHERE vo.visitor = p_visitor;
    who := coalesce(who, p_visitor);
  END IF;
  -- Aggregate-only: retain broad device class, never page paths or referrers.
  INSERT INTO public.site_presence AS sp (visitor, member, path, device, last_seen, is_admin)
  VALUES (who, who LIKE 'u-%', '/', coalesce(nullif(kind, ''), 'unknown'), now(), admin_user)
  ON CONFLICT (visitor) DO UPDATE
    SET member = sp.member OR excluded.member, path = '/',
        device = coalesce(nullif(excluded.device, ''), sp.device),
        last_seen = now(), is_admin = excluded.is_admin;
  IF coalesce(p_beat, false) THEN RETURN; END IF;
  SELECT count(*) INTO recent FROM public.site_visits AS sv
  WHERE sv.visitor = who AND sv.at > now() - interval '1 hour';
  IF recent >= 80 THEN RETURN; END IF;
  INSERT INTO public.site_visits (visitor, member, path, device, ref, machine, is_admin)
  VALUES (who, who LIKE 'u-%', '/', coalesce(nullif(kind, ''), 'unknown'), '', NULL, admin_user);
  IF NOT admin_user THEN
    INSERT INTO public.site_device_daily (day, device, views)
    VALUES (today_local, coalesce(nullif(kind, ''), 'unknown'), 1)
    ON CONFLICT (day, device)
    DO UPDATE SET views = public.site_device_daily.views + 1;
  END IF;
END;
$function$;
