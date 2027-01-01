// The app loads each page's own code only after the main script has started, one wait after another. For the pages most people open first,
// this puts a tiny script in the HTML head that asks for that code at once. The file names come from the finished build.
// A third part, when there is one, names the site: the front page of a subdomain is another page than that of www.
export const PAGE_CODE = [
  ["^/$", ["src/pages/health/HealthHub.tsx"], "^health\\."],
  ["^/$", ["src/pages/next/NextHome.tsx"], "^pulse\\."],
  ["^/$", ["src/pages/CoursesHome.tsx"], "^courses\\."],
  ["^/$", ["src/pages/Index.tsx"]],
  ["^/topic/[^/]+$", ["src/pages/TopicPage.tsx"]],
  ["^/topics$", ["src/pages/TopicsIndex.tsx"]],
  ["^/news$", ["src/pages/News.tsx"]],
  ["^/news/[^/]+$", ["src/pages/NewsRead.tsx"]],
  ["^/questions$", ["src/pages/Questions.tsx"]],
  ["^/questions/[^/]+$", ["src/pages/NewsRead.tsx"]],
  ["^/blog$", ["src/pages/Blog.tsx"]],
  ["^/blog/[^/]+$", ["src/pages/BlogPost.tsx"]],
  ["^/stories$", ["src/pages/Stories.tsx"]],
  ["^/papers$", ["src/pages/PapersLibrary.tsx"]],
  ["^/mcqs$", ["src/pages/McqHub.tsx"]],
  ["^/exam-revision$", ["src/pages/ExamRevisionHub.tsx"]],
  ["^/health$", ["src/pages/health/HealthHub.tsx"]],
  ["^/conditions(/[^/]+)?$", ["src/pages/health/Conditions.tsx"]],
  ["^/(symptom-checker|symptoms(/[^/]+)?)$", ["src/pages/health/Symptoms.tsx"]],
  ["^/medicines(/[^/]+)?$", ["src/pages/health/Medicines.tsx"]],
  ["^/ask-a-doctor$", ["src/pages/health/AskDoctor.tsx"]],
  ["^/read-prescription$", ["src/pages/health/ReadPrescription.tsx"]],
  ["^/outbreaks$", ["src/pages/health/Outbreaks.tsx"]],
  ["^/search$", ["src/pages/GlobalSearch.tsx"]],
  ["^/pulse$", ["src/pages/next/NextHome.tsx"]],
  ["^/courses$", ["src/pages/CoursesHome.tsx"]],
  ["^/opportunities/[^/]+$", ["src/pages/next/OpportunityPage.tsx"]],
  ["^/health-groups$", ["src/pages/next/HealthGroups.tsx"]],
];

/** Every file a page needs, apart from those the main script already brings. */
export function filesFor(bundle, modules) {
  const chunks = Object.values(bundle).filter((c) => c.type === "chunk");
  const walk = (names, seen) => { for (const n of names) if (!seen.has(n)) { seen.add(n); walk(bundle[n]?.imports ?? [], seen); } return seen; };
  const main = walk(chunks.filter((c) => c.isEntry).map((c) => c.fileName), new Set());
  const own = chunks.filter((c) => c.facadeModuleId && modules.some((m) => c.facadeModuleId.replace(/\\/g, "/").split("?")[0].endsWith(m)));
  return [...walk(own.map((c) => c.fileName), new Set())].filter((n) => !main.has(n));
}

export function pageCode() {
  let base = "/";
  return {
    name: "page-code-at-once",
    apply: "build",
    configResolved(config) { base = config.base; },
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        if (!bundle) return html;
        const files = [], rows = [];
        for (const [address, modules, site] of PAGE_CODE) {
          const found = filesFor(bundle, modules);
          if (!found.length) { console.warn(`[page-code] no built file for ${modules.join(", ")}`); continue; }
          rows.push([address, found.map((f) => { if (!files.includes(f)) files.push(f); return files.indexOf(f); }), ...(site ? [site] : [])]);
        }
        const code = `(function(){try{var f=${JSON.stringify(files)},r=${JSON.stringify(rows)},p=location.pathname.replace(/(.)\\/+$/,"$1");r.some(function(x){if(!new RegExp(x[0]).test(p)||(x[2]&&!new RegExp(x[2]).test(location.hostname)))return false;x[1].forEach(function(i){var l=document.createElement("link");l.rel="modulepreload";l.crossOrigin="";l.href=${JSON.stringify(base)}+f[i];document.head.appendChild(l)});return true})}catch(e){}})()`;
        return { html, tags: [{ tag: "script", attrs: { id: "page-code" }, children: code, injectTo: "head" }] };
      },
    },
  };
}
