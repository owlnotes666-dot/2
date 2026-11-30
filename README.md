# AI Customer Support Platform

A demo customer-support workspace inspired by modern help-desk products. The repository contains a FastAPI backend and a Next.js frontend.

## Current capabilities

- Role-aware support authentication for admins and agents, plus customer-facing APIs.
- Agent ticket inbox and ticket management APIs (status, priority, assignment, and team transfer).
- Ticket conversations, public replies, and internal notes.
- Team membership management.
- Knowledge Base article authoring, review, publishing, and customer access to published articles.
- AI ticket analysis and draft reply suggestions backed by published Knowledge Base content. AI suggestions require human review and are never sent automatically.

## Project structure

- apps/backend-ai — FastAPI application and support/customer APIs.
- apps/frontend — Next.js App Router application.
- supabase/migrations — database migrations for the support schema.

## Local development

Run the backend from apps/backend-ai using the repository's Python environment and configure the required Supabase and AI provider variables in .env.

Run the frontend from apps/frontend with the package manager configured for the project and start the Next.js development server.

The Support database schema is separate from any other schemas in the same Supabase project. Do not apply support migrations to unrelated schemas.
