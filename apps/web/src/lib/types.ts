export type Role = "user" | "family" | "caregiver" | "admin";
export type Prefs = {
  font_scale: number; high_contrast: boolean; reduced_motion: boolean; simple_mode: boolean; speech_rate: number; speech_volume: number; speak_answers: boolean;
  sos_method: "hold" | "double" | "single"; sos_countdown: number; emergency_number: string; save_conversations: boolean;
  inactivity_enabled: boolean; inactivity_hours: number; active_from: string; active_until: string;
};
export type Me = { id: string; email: string | null; role: Role; full_name: string; phone: string | null; region: string | null; timezone: string; email_verified: boolean; mfa_enabled: boolean; has_password: boolean; preferences: Prefs };
export type Kind = "activity" | "medication" | "water" | "appointment";
export type LogStatus = "pending" | "done" | "snoozed" | "skipped" | "unconfirmed";
export type AgendaItem = { reminder_id: string; title: string; kind: Kind; instructions: string | null; due_at: string; status: LogStatus | null; acted_at: string | null };
export type Reminder = { id: string; title: string; kind: Kind; instructions: string | null; start_date: string; at_time: string; recurrence: "once" | "daily" | "weekly"; weekdays: number[]; grace_minutes: number; notify_family: boolean; status: "draft" | "active" | "paused"; proposed_by: string | null };
export type Contact = { id: string; name: string; relation: string | null; phone: string; email: string | null; linked_user_id: string | null; priority: number; verified: boolean };
export type SosStatus = "countdown" | "sending" | "delivered" | "unconfirmed" | "failed" | "acknowledged" | "closed" | "cancelled";
export type Sos = {
  id: string; status: SosStatus; is_drill: boolean; send_at: string; server_time: string; created_at: string; responder: string | null; escalation_done: boolean; closed_at: string | null;
  contacts: { contact_id: string | null; name: string; channel: string; status: "queued" | "accepted" | "delivered" | "failed"; error: string | null }[];
  location: { lat: number; lng: number } | null; location_at: string | null; user_name?: string; user_phone?: string | null;
};
export type Notice = { id: string; kind: string; title: string; body: string; data: Record<string, string>; created_at: string; read_at: string | null; received_at: string | null };
export type Member = { id: string; name: string; role: "family" | "caregiver"; phone: string | null; scopes: Record<string, boolean>; ends_on: string | null; is_contact: boolean };
export type Device = { id: string; name: string; kind: "phone" | "sensor"; battery: number | null; last_seen_at: string | null; status: string; device_key?: string; permissions?: Record<string, boolean> };
export type Person = {
  id: string; name: string; phone: string | null; timezone: string; can_propose: boolean; last_active_at: string | null; activity_shared: boolean; agenda: AgendaItem[] | null; devices: Device[] | null;
  emergencies: { id: string; status: SosStatus; is_drill: boolean; created_at: string; responder: string | null }[] | null;
  safety: { id: string; signal: string; status: string; resolution: string | null; created_at: string }[] | null;
};
export type Action = { id: string; agent: string; tool: string; summary: string; status: "proposed" | "executed" | "rejected" | "blocked" | "failed"; result: string | null };
export type ClientAction = { type: "navigate"; to: string } | { type: "call"; name: string; phone: string } | { type: "refresh_preferences" };
export type Reply = { session_id: string; answer: string; ai_active: boolean; notice: string | null; actions: Action[]; client_actions: ClientAction[] };
export type Consents = { system: { scope: string; label: string; granted: boolean }[]; people: { id: string; name: string; role: string; scopes: { scope: string; label: string; granted: boolean }[] }[] };
export type Page<T> = { items: T[]; total: number };
