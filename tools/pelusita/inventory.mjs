import { readFile, readdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const KNOWLEDGE = ["pelusita-v2-knowledge.js", "pelusita-v2-classroom-knowledge.js"];

// Only inspect the two checked-in knowledge modules. No browser, API, tokens,
// student sessions, or network. This is an inventory, NOT an approved catalog.
export async function inventory(root = ROOT) {
  const frontend = resolve(root, "frontend");
  const sources = await Promise.all(KNOWLEDGE.map(async name => ({
    name, code: await readFile(resolve(frontend, "js", name), "utf8")
  })));
  const pages = [];
  for (const page of (await readdir(frontend)).filter(p => p.endsWith(".html")).sort()) {
    const html = await readFile(resolve(frontend, page), "utf8");
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)]
      .map(m => m[1].split("?")[0]);
    const faqs = [], tutorials = [], collisions = [];
    const api = {
      registerFaq(items) {
        for (const item of Array.isArray(items) ? items : [items]) {
          if (faqs.some(f => f.id === item.id)) collisions.push("faq:" + item.id);
          faqs.push({
            id: item.id, question: item.question, short: item.short, long: item.long,
            pages: item.pages, courses: item.courses, roles: item.roles,
            tutorial: item.tutorial, primary: !!item.primary
          });
        }
      },
      registerTutorial(id, tutorial) {
        if (tutorials.some(t => t.id === id)) collisions.push("tutorial:" + id);
        tutorials.push({
          id, title: tutorial.title,
          steps: tutorial.steps.map((s, i) => ({
            index: i, text: s.text, missing: s.missing,
            target: typeof s.target === "string" ? s.target : "[dynamic]"
          }))
        });
      }
    };
    const location = { pathname: "/" + page };
    const document = { readyState: "complete", querySelector: () => null };
    const window = { location, PelusitaV2: api, addEventListener() {} };
    const context = vm.createContext({ window, document, location }, {
      codeGeneration: { strings: false, wasm: false }
    });
    for (const src of scripts) {
      const source = sources.find(s => src === "js/" + s.name);
      if (source) vm.runInContext(source.code, context, { timeout: 1000, filename: source.name });
    }
    pages.push({
      page,
      v2: scripts.includes("js/pelusita-v2.js"),
      faqs, tutorials, collisions,
      note: "Unreviewed; DOM-dependent alternatives and inline/dynamic messages need manual review."
    });
  }
  return { schemaVersion: 1, approved: false, pages };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await inventory(), null, 2));
}
