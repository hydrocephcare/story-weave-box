export function buildListingDescription(vars: TitleVars): string {
  const services = (vars.services || []).slice(0, 2).join(", ");
  const age = vars.age ? `${vars.age}-year-old ` : "";
  const core = `${vars.name} is ${age}escort in ${vars.place}${services ? ` offering ${services}` : ""}. Photos, rates and direct contact.`;
  return truncateDescription(core);
}

export function buildServiceDescription(vars: TitleVars): string {
  return truncateDescription(
    `Find ${vars.service} escorts in Kenya. Browse verified profiles offering ${vars.service}, with photos, listed rates and direct contact.`,
  );
}

export function cleanPublicSlug(rawSlug: string | null | undefined, fallback = "profile"): string {
  return String(rawSlug || "")
    .toLowerCase()
    .trim()
    .replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, "")
    .replace(/-[0-9a-f]{6,12}$/i, "")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || fallback;
}
