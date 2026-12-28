CREATE TABLE public.colors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  hex text NOT NULL UNIQUE CHECK (hex ~ '^#[0-9A-F]{6}$'),
  created_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  deleted_at timestamptz(3)
);

CREATE TRIGGER audit_timestamps
BEFORE INSERT OR UPDATE ON public.colors
FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();

CREATE TABLE public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  color_id uuid NOT NULL REFERENCES public.colors(id),
  name text NOT NULL CHECK (btrim(name) <> ''),
  created_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  deleted_at timestamptz(3)
);

CREATE TRIGGER audit_timestamps
BEFORE INSERT OR UPDATE ON public.tags
FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();

CREATE TABLE public.card_tags (
  card_id uuid NOT NULL REFERENCES public.cards(id),
  tag_id uuid NOT NULL REFERENCES public.tags(id),
  PRIMARY KEY (card_id, tag_id),
  created_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz(3) NOT NULL DEFAULT statement_timestamp(),
  deleted_at timestamptz(3)
);

CREATE TRIGGER audit_timestamps
BEFORE INSERT OR UPDATE ON public.card_tags
FOR EACH ROW EXECUTE FUNCTION public.set_audit_timestamps();

CREATE INDEX tags_color_idx ON public.tags (color_id);
CREATE INDEX card_tags_tag_idx ON public.card_tags (tag_id, card_id);
