export function redact(text: string, patientName?: string) {
  const withoutName = patientName ? text.replaceAll(new RegExp(patientName.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&"), "gi"), "[patient name]") : text;
  return withoutName
    .replace(/\b(?:authorization\s*[:=]\s*(?:bearer\s+)?|bearer\s+)[^\s,;]+/gi, "[credential]")
    .replace(/\b(?:api[_ -]?key|password|secret|token)\s*[:=]\s*[^\s,;]+/gi, "[credential]")
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s]+/gi, "[link]")
    .replace(/\b(?:sk|pk|ghp|github_pat|xox[baprs])[-_][a-z0-9_-]{12,}\b/gi, "[credential]")
    .replace(/\bCURA-[0-9A-F]{24}\b/gi, "[reference]")
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[email]")
    .replace(/(\b\d{4}-\d{2}-\d{2}\b)|\+?\d(?:[ .()-]*\d){7,}/g, (_match, date: string | undefined) => date ?? "[phone or ID]");
}
