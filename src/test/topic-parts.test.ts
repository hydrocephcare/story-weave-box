import { describe, expect, it } from "vitest";
import { examLine, withoutDoses } from "../../supabase/functions/_shared/topicAi.js";

describe("page parts are repaired instead of thrown away", () => {
  it("drops only the sentence that states a dose", () => {
    expect(withoutDoses("Give intravenous artesunate first. The dose is 2.4 mg/kg at 0, 12 and 24 hours. Switch to oral treatment once the patient can swallow.", 500))
      .toBe("Give intravenous artesunate first. Switch to oral treatment once the patient can swallow.");
    expect(withoutDoses("Give 500 mg twice daily.", 500)).toBe("");
    expect(withoutDoses("Check the glucose often.", 500)).toBe("Check the glucose often.");
  });
  it("gives every examiner line the dash the page needs", () => {
    expect(examLine("Why is quinine second line? It causes hypoglycaemia.")).toBe("Why is quinine second line? — It causes hypoglycaemia.");
    expect(examLine("Next step - Check the glucose")).toBe("Next step — Check the glucose");
    expect(examLine({ q: "Next step?", a: "Check the glucose" })).toBe("Next step? — Check the glucose");
    expect(examLine("Already — right")).toBe("Already — right");
  });
});
