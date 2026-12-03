import fs from "node:fs";
import path from "node:path";
import { assessTopicPage, isComprehensiveTopicPage } from "../../src/lib/topicQuality.js";
import { loadPublishedTopicPages } from "./corpus.mjs";

const indexPath = "public/topics/index.json";
if (!fs.existsSync(indexPath)) throw new Error("The topic index is missing; completeness audit cannot run.");
const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
const staticRows = [];
for (const item of index) {
  const file = path.join("public/topics", item.s + ".json");
  const sourceFile = path.join("src/data/topicAi", item.s + ".json");
  const built = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const source = fs.existsSync(sourceFile) ? JSON.parse(fs.readFileSync(sourceFile, "utf8")) : null;
  const published = built.ai;
  const publishedReady = isComprehensiveTopicPage(published);
  const sourceReady = isComprehensiveTopicPage(source);
  const publishedAssessment = assessTopicPage(published);
  const sourceAssessment = assessTopicPage(source);
  staticRows.push({
    slug: item.s,
    name: item.n,
    publishedReady,
    sourceReady,
    issues: publishedAssessment.issues,
    sourceIssues: sourceAssessment.issues,
    metrics: publishedAssessment.metrics,
  });
}

const databaseRows = await loadPublishedTopicPages();
const databaseAudit = databaseRows.map((row) => {
  const assessment = assessTopicPage(row.content);
  return { slug: row.slug, name: row.name, complete: assessment.ok, issues: assessment.issues, metrics: assessment.metrics };
});
const summarize = (rows, key) => {
  const complete = rows.filter((row) => row[key]).length;
  const incomplete = rows.length - complete;
  return {
    total: rows.length,
    complete,
    incomplete,
    completenessPercent: rows.length ? Math.round((complete / rows.length) * 1000) / 10 : 100,
    incompleteExamples: rows.filter((row) => !row[key]).slice(0, 50),
  };
};
const report = {
  generatedAt: new Date().toISOString(),
  standard: "ompath-comprehensive-topic-v1",
  rule: "Only substantive summary and teaching sections count towards 700 teaching words. Images, references, related links and question banks do not count. A page also needs independent clinical review and complete applied learning material.",
  staticTopics: summarize(staticRows, "publishedReady"),
  localGeneratedSources: summarize(staticRows, "sourceReady"),
  neonPublishedTopics: summarize(databaseAudit, "complete"),
};
report.overall = {
  publishedTopicRecords: report.staticTopics.total + report.neonPublishedTopics.total,
  completeRecords: report.staticTopics.complete + report.neonPublishedTopics.complete,
  incompleteRecords: report.staticTopics.incomplete + report.neonPublishedTopics.incomplete,
};
fs.mkdirSync("public", { recursive: true });
fs.writeFileSync("public/topic-completeness.json", JSON.stringify(report, null, 2) + "\n");
console.log("TOPIC COMPLETENESS AUDIT");
console.log(JSON.stringify({
  static: { total: report.staticTopics.total, complete: report.staticTopics.complete, incomplete: report.staticTopics.incomplete, percent: report.staticTopics.completenessPercent },
  localSourcesReady: report.localGeneratedSources.complete,
  neon: { total: report.neonPublishedTopics.total, complete: report.neonPublishedTopics.complete, incomplete: report.neonPublishedTopics.incomplete, percent: report.neonPublishedTopics.completenessPercent },
}, null, 2));
