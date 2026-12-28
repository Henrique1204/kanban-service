CREATE TABLE public.boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> '' AND char_length(name) <= 100),
  created_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  deleted_at timestamptz(3)
);

CREATE TRIGGER audit_timestamps
BEFORE INSERT OR UPDATE ON public.boards
FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();

CREATE TABLE public.columns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.boards(id),
  name text NOT NULL CHECK (btrim(name) <> ''),
  position integer NOT NULL CHECK (position >= 0),
  created_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  deleted_at timestamptz(3)
);

CREATE TRIGGER audit_timestamps
BEFORE INSERT OR UPDATE ON public.columns
FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();

CREATE TABLE public.cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  column_id uuid NOT NULL REFERENCES public.columns(id),
  title text NOT NULL CHECK (btrim(title) <> ''),
  description text,
  position integer NOT NULL CHECK (position >= 0),
  due_date date,
  closed_at timestamptz(3),
  created_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  deleted_at timestamptz(3)
);

CREATE TRIGGER audit_timestamps
BEFORE INSERT OR UPDATE ON public.cards
FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();

CREATE INDEX columns_board_position_idx ON public.columns (board_id, position);
CREATE INDEX cards_column_position_idx ON public.cards (column_id, position);
