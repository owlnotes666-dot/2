from uuid import UUID

from supabase import Client


TICKET_SELECT = """
    id,
    ticket_number,
    subject,
    status,
    priority,
    source,
    created_at,
    updated_at,
    assigned_agent_id,
    customer:customers!tickets_customer_id_fkey(
        id,
        full_name,
        email
    ),
    team:teams!tickets_team_id_fkey(
        id,
        name
    ),
    category:ticket_categories!tickets_category_id_fkey(
        id,
        name
    )
"""


class TicketRepository:
    def __init__(self, client: Client):
        self.client = client

    def list_tickets(
        self,
        *,
        status: str | None = None,
        priority: str | None = None,
        team_id: UUID | None = None,
        assigned_agent_id: UUID | None = None,
        category_id: UUID | None = None,
        unassigned: bool = False,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
        sort_by: str = "created_at",
        sort_order: str = "desc",
        customer_id: UUID | None = None,
    ):
        query = (
            self.client.schema("support")
            .table("tickets")
            .select(
                """
                id,
                ticket_number,
                subject,
                status,
                priority,
                source,
                created_at,
                updated_at,
                assigned_agent_id,
                customer:customers!tickets_customer_id_fkey(
                    id,
                    full_name,
                    email
                ),
                team:teams!tickets_team_id_fkey(
                    id,
                    name
                ),
                category:ticket_categories!tickets_category_id_fkey(
                    id,
                    name
                )
                """,
                count="exact",
            )
        )

        if status:
            query = query.eq("status", status)

        if customer_id:
            query = query.eq("customer_id", str(customer_id))

        if priority:
            query = query.eq("priority", priority)

        if team_id:
            query = query.eq("team_id", str(team_id))

        if assigned_agent_id:
            query = query.eq(
                "assigned_agent_id",
                str(assigned_agent_id),
            )

        if category_id:
            query = query.eq("category_id", str(category_id))

        if unassigned:
            query = query.is_("assigned_agent_id", "null")

        if search:
            term = search.strip()
            pattern = f"%{term}%"
            matching_ticket_ids: set[str] = set()

            if term.isdigit():
                number_matches = (
                    self.client.schema("support")
                    .table("tickets")
                    .select("id")
                    .eq("ticket_number", int(term))
                    .execute()
                )
                matching_ticket_ids.update(
                    item["id"] for item in (number_matches.data or [])
                )

            subject_matches = (
                self.client.schema("support")
                .table("tickets")
                .select("id")
                .ilike("subject", pattern)
                .limit(1000)
                .execute()
            )
            matching_ticket_ids.update(
                item["id"] for item in (subject_matches.data or [])
            )

            name_matches = (
                self.client.schema("support")
                .table("customers")
                .select("id")
                .ilike("full_name", pattern)
                .limit(500)
                .execute()
            )
            email_matches = (
                self.client.schema("support")
                .table("customers")
                .select("id")
                .ilike("email", pattern)
                .limit(500)
                .execute()
            )
            customer_ids = list({
                item["id"]
                for item in (name_matches.data or []) + (email_matches.data or [])
            })
            if customer_ids:
                customer_ticket_matches = (
                    self.client.schema("support")
                    .table("tickets")
                    .select("id")
                    .in_("customer_id", customer_ids)
                    .limit(1000)
                    .execute()
                )
                matching_ticket_ids.update(
                    item["id"] for item in (customer_ticket_matches.data or [])
                )

            message_matches = (
                self.client.schema("support")
                .table("messages")
                .select("conversation_id")
                .ilike("content", pattern)
                .limit(1000)
                .execute()
            )
            conversation_ids = list({
                item["conversation_id"]
                for item in (message_matches.data or [])
            })
            if conversation_ids:
                conversation_matches = (
                    self.client.schema("support")
                    .table("conversations")
                    .select("ticket_id")
                    .in_("id", conversation_ids)
                    .limit(1000)
                    .execute()
                )
                matching_ticket_ids.update(
                    item["ticket_id"]
                    for item in (conversation_matches.data or [])
                )

            if not matching_ticket_ids:
                return (
                    self.client.schema("support")
                    .table("tickets")
                    .select(
                        "id, ticket_number, subject, status, priority, source, "
                        "created_at, updated_at, assigned_agent_id, "
                        "customer:customers!tickets_customer_id_fkey(id, full_name, email), "
                        "team:teams!tickets_team_id_fkey(id, name), "
                        "category:ticket_categories!tickets_category_id_fkey(id, name)",
                        count="exact",
                    )
                    .eq("id", "00000000-0000-0000-0000-000000000000")
                    .range(0, 0)
                    .execute()
                )
            query = query.in_("id", list(matching_ticket_ids))

        start = (page - 1) * page_size
        end = start + page_size - 1

        return (
            query
            .order(sort_by, desc=(sort_order == "desc"))
            .range(start, end)
            .execute()
        )

    def list_categories(self):
        response = (
            self.client.schema("support")
            .table("ticket_categories")
            .select("id, name")
            .order("name")
            .execute()
        )
        return response.data

    def get_ticket(self, ticket_id: UUID):
        response = (
            self.client.schema("support")
            .table("tickets")
            .select(TICKET_SELECT)
            .eq("id", str(ticket_id))
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    def update_ticket(self, ticket_id: UUID, fields: dict):
        response = (
            self.client.schema("support")
            .table("tickets")
            .update(fields)
            .eq("id", str(ticket_id))
            .select(TICKET_SELECT)
            .execute()
        )

        return response.data[0] if response.data else None

    def assign_ticket_agent(
        self,
        ticket_id: UUID,
        agent_id: UUID | None,
    ) -> None:
        self.client.schema("support").rpc(
            "assign_ticket_agent",
            {
                "p_ticket_id": str(ticket_id),
                "p_agent_id": str(agent_id) if agent_id is not None else None,
            },
        ).execute()

    def transfer_ticket(
        self,
        ticket_id: UUID,
        destination_team_id: UUID,
        reason: str,
    ) -> None:
        self.client.schema("support").rpc(
            "transfer_ticket",
            {
                "p_ticket_id": str(ticket_id),
                "p_destination_team_id": str(destination_team_id),
                "p_reason": reason,
            },
        ).execute()

    def category_exists(self, category_id: UUID) -> bool:
        response = (
            self.client.schema("support")
            .table("ticket_categories")
            .select("id")
            .eq("id", str(category_id))
            .limit(1)
            .execute()
        )
        return bool(response.data)

    def is_active_agent(self, agent_id: UUID) -> bool:
        response = (
            self.client.schema("support")
            .table("profiles")
            .select("id")
            .eq("id", str(agent_id))
            .eq("role", "agent")
            .eq("is_active", True)
            .limit(1)
            .execute()
        )
        return bool(response.data)

    def is_agent_member_of_team(
        self,
        agent_id: UUID,
        team_id: UUID,
    ) -> bool:
        response = (
            self.client.schema("support")
            .table("team_members")
            .select("profile_id")
            .eq("profile_id", str(agent_id))
            .eq("team_id", str(team_id))
            .limit(1)
            .execute()
        )
        return bool(response.data)

    def get_conversation(self, ticket_id: UUID):
        response = (
            self.client.schema("support")
            .table("conversations")
            .select("id")
            .eq("ticket_id", str(ticket_id))
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    def create_message(
        self,
        *,
        conversation_id: UUID,
        sender_profile_id: UUID,
        content: str,
        is_internal: bool,
    ):
        response = (
            self.client.schema("support")
            .table("messages")
            .insert(
                {
                    "conversation_id": str(conversation_id),
                    "sender_type": "agent",
                    "sender_profile_id": str(sender_profile_id),
                    "customer_id": None,
                    "content": content,
                    "is_internal": is_internal,
                }
            )
            .select(
                """
                id,
                sender_type,
                sender_profile_id,
                customer_id,
                content,
                is_internal,
                created_at
                """
            )
            .execute()
        )

        return response.data[0] if response.data else None

    def list_messages(self, conversation_id: UUID):
        response = (
            self.client.schema("support")
            .table("messages")
            .select(
                """
                id,
                sender_type,
                sender_profile_id,
                customer_id,
                content,
                is_internal,
                created_at
                """
            )
            .eq("conversation_id", str(conversation_id))
            .order("created_at", desc=False)
            .execute()
        )

        return response.data

    def get_ticket_sla(self, ticket_id: UUID):
        response = (
            self.client.schema("support")
            .table("ticket_sla")
            .select(
                "ticket_id,calendar_id,policy_id,first_response_due_at,"
                "resolution_due_at,first_responded_at,resolved_at,created_at,"
                "calendar:business_calendars!ticket_sla_calendar_id_fkey("
                "code,timezone,opens_at,closes_at,workdays),"
                "policy:sla_policies!ticket_sla_policy_id_fkey("
                "first_response_minutes,resolution_minutes,warning_percent)"
            )
            .eq("ticket_id", str(ticket_id))
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def list_calendar_holidays(self, calendar_id: UUID, start_date: str, end_date: str):
        response = (
            self.client.schema("support")
            .table("business_calendar_holidays")
            .select("holiday_date,is_working_day")
            .eq("calendar_id", str(calendar_id))
            .gte("holiday_date", start_date)
            .lte("holiday_date", end_date)
            .execute()
        )
        return response.data or []

    def list_ticket_activity(self, ticket_id: UUID):
        response = (
            self.client.schema("support")
            .table("ticket_activity_events")
            .select("id, event_type, actor_user_id, actor_label, old_value, new_value, metadata, created_at")
            .eq("ticket_id", str(ticket_id))
            .order("created_at", desc=True)
            .order("id", desc=True)
            .limit(200)
            .execute()
        )
        return response.data

    def list_assignment_history(self, ticket_id: UUID):
        response = (
            self.client.schema("support")
            .table("ticket_assignments")
            .select(
                """
                id,
                from_team_id,
                to_team_id,
                from_agent_id,
                to_agent_id,
                changed_by,
                reason,
                created_at,
                from_team:teams!ticket_assignments_from_team_id_fkey(
                    id,
                    name
                ),
                to_team:teams!ticket_assignments_to_team_id_fkey(
                    id,
                    name
                )
                """
            )
            .eq("ticket_id", str(ticket_id))
            .order("created_at", desc=False)
            .execute()
        )

        return response.data
