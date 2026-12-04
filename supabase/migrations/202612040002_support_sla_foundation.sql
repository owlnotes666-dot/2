-- Business-hours calendars and SLA persistence for Support.
-- All objects are isolated in the support schema.

CREATE TABLE support.business_calendars (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE CHECK (length(trim(code)) BETWEEN 1 AND 80),
    name text NOT NULL,
    timezone text NOT NULL,
    workdays smallint[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::smallint[],
    opens_at time NOT NULL DEFAULT '09:00',
    closes_at time NOT NULL DEFAULT '17:00',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT business_calendar_workdays_valid
        CHECK (cardinality(workdays) BETWEEN 1 AND 7
           AND workdays <@ ARRAY[1,2,3,4,5,6,7]::smallint[]),
    CONSTRAINT business_calendar_hours_valid CHECK (opens_at < closes_at)
);

INSERT INTO support.business_calendars (code, name, timezone)
VALUES
    ('europe', 'Europe (Germany default)', 'Europe/Berlin'),
    ('usa', 'United States (Eastern default)', 'America/New_York')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE support.business_calendar_holidays (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    calendar_id uuid NOT NULL REFERENCES support.business_calendars(id) ON DELETE CASCADE,
    holiday_date date NOT NULL,
    name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    is_working_day boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (calendar_id, holiday_date)
);

CREATE INDEX business_calendar_holidays_date_idx
    ON support.business_calendar_holidays(calendar_id, holiday_date);

CREATE TABLE support.team_business_calendars (
    team_id uuid PRIMARY KEY REFERENCES support.teams(id) ON DELETE CASCADE,
    calendar_id uuid NOT NULL REFERENCES support.business_calendars(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE support.sla_policies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    priority text NOT NULL CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    first_response_minutes integer NOT NULL CHECK (first_response_minutes BETWEEN 1 AND 100800),
    resolution_minutes integer NOT NULL CHECK (resolution_minutes BETWEEN 1 AND 100800),
    warning_percent smallint NOT NULL DEFAULT 75 CHECK (warning_percent BETWEEN 1 AND 99),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (priority)
);

INSERT INTO support.sla_policies
    (name, priority, first_response_minutes, resolution_minutes, warning_percent)
VALUES
    ('Urgent SLA', 'urgent', 15, 240, 75),
    ('High SLA', 'high', 60, 480, 75),
    ('Normal SLA', 'normal', 240, 1440, 75),
    ('Low SLA', 'low', 480, 4320, 75)
ON CONFLICT (priority) DO NOTHING;

CREATE TABLE support.ticket_sla (
    ticket_id uuid PRIMARY KEY REFERENCES support.tickets(id) ON DELETE CASCADE,
    calendar_id uuid NOT NULL REFERENCES support.business_calendars(id),
    policy_id uuid NOT NULL REFERENCES support.sla_policies(id),
    first_response_due_at timestamptz,
    resolution_due_at timestamptz NOT NULL,
    first_responded_at timestamptz,
    resolution_started_at timestamptz NOT NULL,
    resolved_at timestamptz,
    first_response_breached_at timestamptz,
    resolution_breached_at timestamptz,
    warning_sent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ticket_sla_resolution_due_idx
    ON support.ticket_sla(resolution_due_at)
    WHERE resolved_at IS NULL;

CREATE INDEX ticket_sla_first_response_due_idx
    ON support.ticket_sla(first_response_due_at)
    WHERE first_responded_at IS NULL;

CREATE TABLE support.sla_escalation_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL REFERENCES support.tickets(id) ON DELETE CASCADE,
    event_type text NOT NULL CHECK (event_type IN (
        'warning', 'first_response_breached', 'resolution_breached',
        'risk_detected', 'escalation_recommended', 'escalation_accepted',
        'escalation_rejected'
    )),
    risk_level text CHECK (risk_level IS NULL OR risk_level IN ('low', 'medium', 'high')),
    details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
    actor_user_id uuid REFERENCES support.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sla_escalation_history_ticket_idx
    ON support.sla_escalation_history(ticket_id, created_at DESC);

ALTER TABLE support.business_calendars ENABLE ROW LEVEL SECURITY;
ALTER TABLE support.business_calendar_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE support.team_business_calendars ENABLE ROW LEVEL SECURITY;
ALTER TABLE support.sla_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE support.ticket_sla ENABLE ROW LEVEL SECURITY;
ALTER TABLE support.sla_escalation_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE support.business_calendars,
    support.business_calendar_holidays, support.team_business_calendars,
    support.sla_policies, support.ticket_sla, support.sla_escalation_history
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE support.business_calendars,
    support.business_calendar_holidays, support.team_business_calendars,
    support.sla_policies TO authenticated;
GRANT SELECT ON TABLE support.ticket_sla,
    support.sla_escalation_history TO authenticated;

-- SLA configuration and operational data are visible only to active Support staff.
-- Customers use their public ticket APIs and must not read internal SLA clocks.
CREATE POLICY business_calendars_read_support_staff
ON support.business_calendars FOR SELECT TO authenticated
USING (EXISTS (
    SELECT 1 FROM support.profiles p
    WHERE p.id = auth.uid() AND p.is_active = true
      AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
));

CREATE POLICY business_calendar_holidays_read_support_staff
ON support.business_calendar_holidays FOR SELECT TO authenticated
USING (EXISTS (
    SELECT 1 FROM support.profiles p
    WHERE p.id = auth.uid() AND p.is_active = true
      AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
));

CREATE POLICY team_business_calendars_read_support_staff
ON support.team_business_calendars FOR SELECT TO authenticated
USING (EXISTS (
    SELECT 1 FROM support.profiles p
    WHERE p.id = auth.uid() AND p.is_active = true
      AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
));

CREATE POLICY sla_policies_read_support_staff
ON support.sla_policies FOR SELECT TO authenticated
USING (EXISTS (
    SELECT 1 FROM support.profiles p
    WHERE p.id = auth.uid() AND p.is_active = true
      AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
));

CREATE POLICY ticket_sla_read_accessible
ON support.ticket_sla FOR SELECT TO authenticated
USING (
    support.can_access_ticket(ticket_id)
    AND EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
    )
);

CREATE POLICY sla_escalation_history_read_accessible
ON support.sla_escalation_history FOR SELECT TO authenticated
USING (
    support.can_access_ticket(ticket_id)
    AND EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
    )
);

COMMENT ON TABLE support.business_calendars IS
    'Configurable business-hours calendars. Europe defaults to Europe/Berlin; USA defaults to America/New_York.';
COMMENT ON TABLE support.ticket_sla IS
    'Persisted business-time SLA deadlines; deadlines are calculated by the backend using the assigned team calendar.';
