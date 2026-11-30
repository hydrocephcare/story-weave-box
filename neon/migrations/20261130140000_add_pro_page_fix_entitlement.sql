-- Pro-only Gemini repair for existing published study pages.
-- Reuse the existing deepNotes premium entitlement; the default free allowance is zero.
DO $migration$
DECLARE
  definition text;
BEGIN
  SELECT pg_get_functiondef('public.consume_feature(text,integer)'::regprocedure)
    INTO definition;

  IF definition IS NULL THEN
    RAISE EXCEPTION 'public.consume_feature(text,integer) is unavailable';
  END IF;

  IF position('when ''ai_page_fix'' then ''deepNotes''' in definition) = 0 THEN
    definition := replace(
      definition,
      'when ''ai_note_generation'' then ''deepNotes''',
      'when ''ai_note_generation'' then ''deepNotes''
    when ''ai_page_fix'' then ''deepNotes'''
    );
  END IF;

  IF position('when ''ai_page_fix'' then v_key' in definition) = 0 THEN
    definition := replace(
      definition,
      'when ''ai_essay_generation'' then v_key := ''free_ai_essay_generation_weekly''; v_period_type := ''week'';',
      'when ''ai_essay_generation'' then v_key := ''free_ai_essay_generation_weekly''; v_period_type := ''week'';
    when ''ai_page_fix'' then v_key := ''free_ai_page_fix_weekly''; v_period_type := ''week'';'
    );
  END IF;

  IF position('when ''ai_page_fix'' then ''deepNotes''' in definition) = 0
     OR position('when ''ai_page_fix'' then v_key' in definition) = 0 THEN
    RAISE EXCEPTION 'Could not safely extend consume_feature for ai_page_fix';
  END IF;

  EXECUTE definition;
END
$migration$;
