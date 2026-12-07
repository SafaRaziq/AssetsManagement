-- =============================================================================
-- Phase 2 fix: "select" custom fields must have a list of options.
--
-- The first version of this CHECK let a select field without options through:
-- with options = NULL, the expression evaluated to NULL (not false), and
-- Postgres treats a NULL CHECK result as "passed". Found by the pgTAP test
-- "a select field needs a list of options".
--
-- The CASE below always returns true or false, never NULL:
--   - non-select fields must have no options
--   - select fields need a JSON array with at least one choice
-- =============================================================================
alter table public.custom_field_definitions
  drop constraint custom_field_definitions_check;

alter table public.custom_field_definitions
  add constraint custom_field_definitions_options_check check (
    case
      when field_type <> 'select' then options is null
      when jsonb_typeof(options) = 'array' then jsonb_array_length(options) > 0
      else false
    end
  );
