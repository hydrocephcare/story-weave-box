-- Ensure a source page can have only one live, public AI-generated deck.
-- Existing scheduled note_generated decks are left untouched.
create unique index if not exists flashcard_sets_ai_generated_source_unique
  on public.flashcard_sets (source_reference, source_type)
  where source_type = 'ai_generated'
    and source_reference is not null
    and published = true
    and deleted_at is null;
