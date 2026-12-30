// The main version of the site only accepts a commit that carries the "ready-for-main" check. A pull request gets it from the tests and the build
// (.github/workflows/quality.yml). A daily job gets it here, and only when every file it changed is a content file and every JSON file still opens.
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const CHECK = "ready-for-main";
const CONTENT = [
  /^public\/(topics|pictures|data|wrap)\//,
  /^src\/data\//,
  /^public\/(image-sitemap\.xml|topic-completeness\.json)$/,
  /^scripts\/pictures\/covers-refused\.json$/,
  /^package-lock\.json$/,
];

/** The first reason a daily job may not save these files, or an empty string. `read` gives a file's text, or null when it was deleted. */
export function refuse(files, read) {
  if (!files.length) return "nothing changed";
  for (const f of files) {
    if (f.includes("..") || !CONTENT.some((c) => c.test(f))) return `${f} is not a content file`;
    if (!f.endsWith(".json")) continue;
    const text = read(f);
    if (text === null) continue;
    try { JSON.parse(text); } catch { return `${f} is not valid JSON`; }
  }
  return "";
}

const git = (args) => spawnSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

/** Saves the current commit to main. Returns true when it is saved, false when another update came first. */
export async function pushToMain() {
  const list = git(["diff", "--name-only", "-z", "--no-renames", "origin/main", "HEAD"]);
  if (list.status !== 0) throw new Error("Could not list the changes: " + list.stderr);
  const files = list.stdout.split("\0").filter(Boolean);
  const reason = refuse(files, (f) => { const r = git(["show", "HEAD:" + f]); return r.status === 0 ? r.stdout : null; });
  if (reason) throw new Error("Not saved to main: " + reason);
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPOSITORY;
  if (token && repo) {
    // The commit has to be on GitHub before it can carry a check. A plain ref, not a branch, so that no preview of the site is built for it.
    const ref = `refs/auto/${process.env.GITHUB_RUN_ID || "run"}-${process.env.GITHUB_JOB || "job"}`;
    const up = git(["push", "--force", "origin", `HEAD:${ref}`]);
    if (up.status !== 0) throw new Error("Could not upload the commit: " + up.stderr);
    try {
      const sha = git(["rev-parse", "HEAD"]).stdout.trim();
      const r = await fetch(`https://api.github.com/repos/${repo}/statuses/${sha}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json" },
        body: JSON.stringify({ state: "success", context: CHECK, description: `${files.length} content files checked` }),
      });
      if (!r.ok) throw new Error(`Could not mark the commit as checked (HTTP ${r.status}).`);
      return pushed(git(["push", "origin", "HEAD:main"]));
    } finally { git(["push", "origin", `:${ref}`]); }
  }
  return pushed(git(["push", "origin", "HEAD:main"]));
}
function pushed(r) {
  if (r.status === 0) return true;
  console.warn(String(r.stderr).trim().split("\n").slice(-4).join("\n"));
  return false;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!(await pushToMain())) process.exit(1);
}
