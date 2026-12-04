-- Admin-managed holiday exceptions for Support business calendars.
CREATE OR REPLACE FUNCTION support.admin_upsert_business_calendar_holiday(
    p_calendar_id uuid,
    p_holiday_date date,
    p_name text,
    p_is_working_day boolean
)
RETURNS support.business_calendar_holidays
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_row support.business_calendar_holidays;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id=auth.uid() AND p.is_active=true
          AND p.role='admin'::support.support_role
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.' USING ERRCODE='P0001';
    END IF;
    IF p_calendar_id IS NULL OR p_holiday_date IS NULL
       OR length(trim(coalesce(p_name,''))) NOT BETWEEN 1 AND 120
       OR p_is_working_day IS NULL
       OR NOT EXISTS (SELECT 1 FROM support.business_calendars c WHERE c.id=p_calendar_id) THEN
        RAISE EXCEPTION 'Invalid business calendar holiday.' USING ERRCODE='P0001';
    END IF;

    INSERT INTO support.business_calendar_holidays(calendar_id,holiday_date,name,is_working_day)
    VALUES(p_calendar_id,p_holiday_date,trim(p_name),p_is_working_day)
    ON CONFLICT(calendar_id,holiday_date) DO UPDATE SET
        name=EXCLUDED.name,is_working_day=EXCLUDED.is_working_day
    RETURNING * INTO v_row;
    RETURN v_row;
END;
$$;
ALTER FUNCTION support.admin_upsert_business_calendar_holiday(uuid,date,text,boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.admin_upsert_business_calendar_holiday(uuid,date,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION support.admin_upsert_business_calendar_holiday(uuid,date,text,boolean) TO authenticated,postgres;
