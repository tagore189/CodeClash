// Preserve the primary sources expected by older clients without accepting
// a second, potentially contradictory copy from the participant.
export function submissionSources(body) {
  const { sourceFiles, htmlCode = "", cssCode = "", jsCode = "" } = body;
  if (!sourceFiles) return { htmlCode, cssCode, jsCode };
  function primary(pattern, preferred) {
    const files = sourceFiles.filter(file => pattern.test(file.filename));
    return (files.find(file => preferred.test(file.filename)) ?? files[0])?.content ?? "";
  }
  return {
    sourceFiles,
    htmlCode: primary(/\.html$/, /index|main/),
    cssCode: primary(/\.css$/, /index|main|style/),
    jsCode: primary(/\.(js|ts)$/, /index|main|script/),
  };
}
