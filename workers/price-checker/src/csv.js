// Small streaming CSV reader (RFC 4180 quotes, "" escapes, CRLF). Yields arrays of strings.
export async function* csvRows(stream, delimiter = ",") {
  const reader = stream.getReader();
  const dec = new TextDecoder("utf-8");
  let field = "", row = [], inQ = false, pendingQuote = false, first = true;
  const push = (ch) => { field += ch; };
  function* handle(text) {
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) {
        if (pendingQuote) {
          pendingQuote = false;
          if (c === '"') { push('"'); continue; }
          inQ = false; // closing quote; fall through to normal handling
        } else if (c === '"') { pendingQuote = true; continue; }
        else { push(c); continue; }
      }
      if (c === '"' && field === "") { inQ = true; continue; }
      if (c === delimiter) { row.push(field); field = ""; continue; }
      if (c === "\n") { row.push(field); field = ""; yield row; row = []; continue; }
      if (c === "\r") continue;
      push(c);
    }
  }
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    let text = dec.decode(value, { stream: true });
    if (first) { first = false; if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); }
    yield* handle(text);
  }
  let tail = dec.decode();
  if (tail) yield* handle(tail);
  if (pendingQuote) inQ = false;
  if (field !== "" || row.length) { row.push(field); yield row; }
}

// Header names are matched loosely: lower case, letters and digits only ("Search Price" -> "searchprice").
export const normHeader = (h) => String(h || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Returns objects keyed by normalised header.
export async function* csvObjects(stream, delimiter) {
  let head = null;
  for await (const row of csvRows(stream, delimiter)) {
    if (!head) { if (row.length === 1 && row[0] === "") continue; head = row.map(normHeader); continue; }
    if (row.length === 1 && row[0] === "") continue;
    const o = {};
    for (let i = 0; i < head.length; i++) o[head[i]] = row[i] === undefined ? "" : row[i].trim();
    yield o;
  }
}

// First non-empty value among candidate column names.
export function pick(o, names) {
  for (const n of names) { const v = o[n]; if (v !== undefined && v !== "") return v; }
  return "";
}
