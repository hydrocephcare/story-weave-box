/**
 * One publication-quality gate for every OmpathStudy topic-page path.
 * References, images, related links and question banks are supplementary;
 * only the summary and teaching sections count towards substantive teaching.
 * Clinical accuracy/completeness still requires the independent AI review.
 */
const words = (value) => String(value ?? "").replace(/[\x60*_>#|]/g, " ").split(/\s+/).filter(Boolean);
const plain = (value) => String(value ?? "").replace(/<[^>]*>/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();

export function assessTopicPage(page) {
  const issues = [];
  if (!page || typeof page !== "object" || page.medical !== true) issues.push("not_a_medical_topic_page");
  if (page?.aiReview?.status !== "passed" || !String(page?.aiReview?.model ?? "").trim()) issues.push("independent_clinical_review_not_passed");
  if (Array.isArray(page?.aiReview?.issues) && page.aiReview.issues.some((item) => ["high", "medium"].includes(item?.severity))) issues.push("unresolved_clinical_review_findings");
  if (plain(page?.clinicalScope).length < 20) issues.push("missing_clinical_scope");
  if (plain(page?.summary).length < 100) issues.push("summary_too_short");

  const sections = Array.isArray(page?.sections) ? page.sections : [];
  if (sections.length < 9) issues.push("fewer_than_9_teaching_sections");
  let teaching = [page?.summary];
  let weakSections = 0;
  for (const section of sections) {
    const bullets = Array.isArray(section?.b) ? section.b.filter((x) => plain(x).length >= 8) : [];
    const rows = Array.isArray(section?.t) ? section.t.filter((x) => plain(x?.a).length >= 2 && plain(x?.b).length >= 12) : [];
    const paragraph = plain(section?.p);
    const structured = [...bullets, ...rows.flatMap((row) => [row.a, row.b])].join(" ");
    const structuredWords = words(structured).length;
    const paragraphWords = words(paragraph).length;
    if (!plain(section?.h) || (bullets.length < 3 && rows.length < 2) || (structuredWords < 24 && paragraphWords < 35)) weakSections++;
    teaching.push(section?.h, section?.p, ...bullets, ...rows.flatMap((row) => [row.a, row.b]));
  }
  if (weakSections) issues.push("thin_or_unstructured_sections:" + weakSections);
  const teachingWords = words(plain(teaching.filter(Boolean).join(" "))).length;
  if (teachingWords < 700) issues.push("fewer_than_700_teaching_words");

  const exam = Array.isArray(page?.exam) ? page.exam : [];
  if (exam.filter((item) => String(item).includes("—")).length < 8) issues.push("fewer_than_8_answered_exam_prompts");
  const faq = Array.isArray(page?.faq) ? page.faq.filter((item) => plain(item?.q).length >= 8 && plain(item?.a).length >= 20) : [];
  if (faq.length < 3) issues.push("fewer_than_3_useful_faqs");
  const mcqs = Array.isArray(page?.mcqs) ? page.mcqs.filter((item) => plain(item?.q).length >= 12
    && Array.isArray(item?.o) && item.o.length === 5 && item.o.every((option) => plain(option).length >= 1)
    && Number.isInteger(item?.a) && item.a >= 0 && item.a < 5 && plain(item?.e).length >= 20) : [];
  if (mcqs.length < 8) issues.push("fewer_than_8_valid_mcqs");
  const saqs = Array.isArray(page?.saqs) ? page.saqs.filter((item) => plain(item?.q).length >= 12 && plain(item?.answer).length >= 60) : [];
  if (saqs.length < 3) issues.push("fewer_than_3_model_answer_saqs");
  const essays = Array.isArray(page?.essays) ? page.essays.filter((item) => plain(item?.q).length >= 12 && plain(item?.answer).length >= 60) : [];
  if (essays.length < 1) issues.push("missing_model_answer_essay");

  return {
    ok: issues.length === 0,
    issues,
    metrics: { teachingWords, sections: sections.length, weakSections, examPrompts: exam.length, faqs: faq.length, mcqs: mcqs.length, saqs: saqs.length, essays: essays.length },
  };
}

export function isComprehensiveTopicPage(page) {
  return assessTopicPage(page).ok;
}
