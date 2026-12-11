BEGIN;
CREATE TABLE public_content_revision (
  singleton boolean PRIMARY KEY CHECK (singleton),
  revision bigint NOT NULL
);
INSERT INTO public_content_revision VALUES (true, 0);

CREATE FUNCTION advance_public_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public_content_revision SET revision = NEW.id WHERE singleton;
  RETURN NULL;
END;
$$;

-- The change IDs already follow commit order. Keep the latest public one
-- independently of the dashboard stream's bounded replay history.
CREATE TRIGGER advance_public_revision AFTER INSERT ON dashboard_changes
FOR EACH ROW WHEN (NEW.resource IN ('events', 'categories', 'programme', 'factions',
  'sponsors', 'teams', 'members', 'gallery', 'merchandise', 'channels', 'topics'))
EXECUTE FUNCTION advance_public_revision();
COMMIT;
