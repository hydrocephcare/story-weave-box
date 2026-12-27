import { expect, it } from "vitest";
import { withoutDeadBooks } from "../../api/_lib/student-data.js";

it("hides a book whose Drive file is gone and keeps the others in place", () => {
  const all = { books: [["a", "Anatomy", 0], ["b", "Gone", 0], ["c", "Surgery", 0]], shelves: [{ key: "x", subjects: [{ name: "Both", b: [0, 1, 2] }, { name: "Only gone", b: [1] }] }] };
  const got = withoutDeadBooks(all, ["b"]);
  expect(got.shelves[0].subjects).toEqual([{ name: "Both", b: [0, 2] }]);
  expect(got.books).toHaveLength(3);
});
