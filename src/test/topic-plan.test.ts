import { describe, expect, it } from "vitest";
import { planSections } from "../../supabase/functions/_shared/topicPlan.js";
import { headingsFor } from "../../supabase/functions/_shared/topicAi.js";
import { formatArticleBlueprint, getArticleBlueprint } from "../../api/_lib/articleBlueprint.js";

const plan = (name: string, category = "Medicine") => headingsFor(category, name) as string[];
describe("the sections a topic must have", () => {
  it("covers HIV from cause to prevention, with its life cycle and its drugs", () => {
    const p = plan("HIV and AIDS").join(" | ");
    for (const key of ["Definition", "Epidemiology", "organism", "Viral life cycle", "Pathogenesis", "Pathology", "Clinical features", "Investigations", "Differential", "Management", "Pharmacology", "Complications", "Special groups", "Prevention"]) expect(p).toContain(key);
  });
  it("gives a parasite its life cycle and a cancer its staging, and nothing that does not belong", () => {
    expect(plan("Malaria")).toContain("Life cycle, step by step");
    expect(plan("Breast cancer")).toContain("Grading and staging");
    expect(plan("Breast cancer").join()).not.toContain("ife cycle");
    expect(plan("Bacterial meningitis").join()).not.toContain("ife cycle");
    expect(plan("Schizophrenia", "Psychiatry").join()).not.toContain("gross");
  });
  it("shapes symptoms, tests and procedures differently", () => {
    expect(plan("Jaundice")).toContain("Causes that must not be missed");
    expect(plan("Lumbar puncture")).toContain("Steps in order");
    expect(plan("Liver function tests")).toContain("What can give a false result");
  });
  it("never asks for more sections than a page can store", () => {
    for (const n of ["Acute HIV infection in pregnancy", "Cerebral malaria", "Congenital syphilis", "Acute viral hepatitis B"]) expect(plan(n).length).toBeLessThanOrEqual(16);
    expect(plan("Acute HIV infection in pregnancy").at(-1)).toBe("Prevention and control");
  });
  it("leaves anatomy and other kinds on their own lists, and blogs follow the same plan", () => {
    expect(planSections("anatomy", "Femoral triangle")).toBeNull();
    expect(formatArticleBlueprint(getArticleBlueprint("Schistosomiasis infection", "Internal Medicine"))).toContain("Life cycle, step by step");
  });
});
