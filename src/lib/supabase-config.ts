// Canonical production backend (the project's own Supabase instance).
// Kept here so every direct REST / edge-function call uses the same host as
// the generated client, regardless of build-time environment variables.
export const SUPABASE_URL = "https://rcntjfzivtnijnkliouc.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP";
export const SUPABASE_FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;
