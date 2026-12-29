CREATE TABLE doctors (
  id text PRIMARY KEY, name text NOT NULL, specialty text NOT NULL, fee integer NOT NULL, availability jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), token_hash text UNIQUE NOT NULL, draft jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES sessions(id),
  doctor_id text NOT NULL REFERENCES doctors(id), reference text UNIQUE NOT NULL, patient_name text NOT NULL,
  phone text NOT NULL CONSTRAINT appointments_synthetic_phone CHECK (phone ~ '^[+]1[2-9][0-9]{2}55501[0-9]{2}$'),
  starts_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'booked'
    CONSTRAINT appointments_status CHECK (status IN ('booked', 'cancelled')),
  version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX appointments_active_slot ON appointments (doctor_id, starts_at) WHERE status = 'booked';
--> statement-breakpoint
CREATE INDEX appointments_session ON appointments (session_id);
--> statement-breakpoint
CREATE TABLE proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES sessions(id),
  action text NOT NULL, payload jsonb NOT NULL, status text NOT NULL DEFAULT 'pending', result jsonb, expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX proposals_session_pending ON proposals (session_id) WHERE status = 'pending';
--> statement-breakpoint
CREATE TABLE messages (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, session_id uuid NOT NULL REFERENCES sessions(id),
  role text NOT NULL, body text NOT NULL, metadata jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX messages_session_order ON messages (session_id, id);
--> statement-breakpoint
CREATE TABLE support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES sessions(id),
  reason text NOT NULL, status text NOT NULL DEFAULT 'open', created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
--> statement-breakpoint
CREATE UNIQUE INDEX support_session_open ON support_requests (session_id) WHERE status = 'open';
--> statement-breakpoint
CREATE TABLE audit_events (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, session_id uuid REFERENCES sessions(id),
  event text NOT NULL, outcome text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE rate_limits (key text PRIMARY KEY, "window" integer NOT NULL, hits integer NOT NULL);
