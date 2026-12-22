import { getSubmissionFiles } from "./compiler.js";

// Build the same single-page document for the editor and the host. Only the
// isolated preview runner renders this string. Keep file insertion order.
export function buildWorkspacePreview(files) {
  const { html } = getSubmissionFiles(files);
  const entries = Object.entries(files);
  const styles = entries.filter(([name]) => name.endsWith(".css"))
    .map(([, code]) => `<style>${code}</style>`).join("\n");
  const scripts = entries.filter(([name]) => /\.(js|ts)$/.test(name))
    .map(([, code]) => `<script>${code.replace(/<\/script>/gi, "<\\/script>")}</script>`).join("\n");
  let page = html ? files[html] :
    "<h1>No HTML file found</h1><p>Please create an HTML file to see the preview.</p>";
  const title = page.match(/<title[^>]*>(.*?)<\/title>/i)?.[1].trim() || "No Title";
  const heading = `<div id="preview-title" style="background:#f0f0f0;padding:10px;font-weight:bold;margin-bottom:10px">Title: ${title}</div>`;

  if (!/<html\b/i.test(page)) {
    return `<!doctype html><html lang="en"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Preview</title>${styles}</head><body>${heading}${page}${scripts}</body></html>`;
  }

  // Inline tags can coexist with files. Callback replacements preserve
  // literal dollar signs in user code, including JS replacement patterns.
  page = /<\/head\s*>/i.test(page)
    ? page.replace(/<\/head\s*>/i, tag => styles + tag)
    : page.replace(/<html\b[^>]*>/i, tag => tag + "<head>" + styles + "</head>");
  page = /<body\b[^>]*>/i.test(page)
    ? page.replace(/<body\b[^>]*>/i, tag => tag + heading)
    : page.replace(/<\/head\s*>/i, tag => tag + "<body>" + heading);
  return /<\/(body|html)\s*>/i.test(page)
    ? page.replace(/<\/(body|html)\s*>/i, tag => scripts + tag)
    : page + scripts;
}
