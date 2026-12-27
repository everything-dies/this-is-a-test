const rules = [
  ['block', 'credential', /\bBearer\s+\S+|\b(?:password|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*[^\s,;]+|\b(?:sk|pk)_(?:live|test)_[a-z0-9]+|\bgh[pousr]_[A-Za-z0-9_]{20,}|\bsk-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i],
  ['block', 'jwt', /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/],
  ['block', 'email', /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i],
  ['block', 'url', /https?:\/\/[^\s/]+/i],
  ['warn', 'number', /(?:^|\/)\d+(?=\/|$)|\b\d{6,}\b|[$€£]\s*\d+(?:[.,]\d+)?/]
];
export function lintExport(journey, markdown) {
  const blocking = [], warnings = [];
  function scan(value, path) {
    if (typeof value === 'string') { for (const [severity, code, pattern] of rules) if (pattern.test(value)) (severity === 'block' ? blocking : warnings).push({severity, code, path, message: `${code} found in ${path}`}); }
    else if (Array.isArray(value)) value.forEach((v, i) => scan(v, `${path}[${i}]`));
    else if (value && typeof value === 'object') for (const [key, v] of Object.entries(value)) { scan(key, `${path} (key)`); scan(v, path ? `${path}.${key}` : key); }
  }
  scan(journey, 'journey'); if (markdown !== undefined) scan(markdown, 'markdown');
  return {ok: blocking.length === 0, blocking, warnings};
}
