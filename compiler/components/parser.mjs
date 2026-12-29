// ---------------------------------------------------------------------------
// Balanced Stack Parser for <ui-*> Build-Time Components
// ---------------------------------------------------------------------------
function parseAttributes(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    const [, name, dq, sq, uq] = m;
    attrs[name] = dq ?? sq ?? uq ?? true;
  }
  return attrs;
}

function findNextTag(html, fromIndex) {
  const re = /<(\/?)ui-([a-z0-9-]+)\b/g;
  re.lastIndex = fromIndex;
  const match = re.exec(html);
  if (!match) return null;

  const start = match.index;
  const isClose = match[1] === '/';
  const name = match[2];

  // Scan forward respecting quotes to find closing '>'
  let i = re.lastIndex;
  let quote = null;
  while (i < html.length) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      break;
    }
    i++;
  }
  if (i >= html.length) {
    throw new Error(`Unclosed <ui-${name}> tag at index ${start}`);
  }

  const rawInner = html.slice(re.lastIndex, i);
  const selfClosing = !isClose && rawInner.trimEnd().endsWith('/');
  const attrSlice = selfClosing ? rawInner.trimEnd().slice(0, -1) : rawInner;

  return {
    start,
    end: i + 1,
    isClose,
    selfClosing,
    name,
    attrs: isClose ? {} : parseAttributes(attrSlice),
  };
}

function renderTemplate(html, registry) {
  // Recursively find matching outermost or innermost <ui-*> nodes via stack
  let current = html;
  while (true) {
    const stack = [];
    let pos = 0;
    let resolvedAny = false;

    while (pos < current.length) {
      const tag = findNextTag(current, pos);
      if (!tag) break;

      if (tag.selfClosing) {
        const handler = registry[tag.name];
        if (!handler) throw new Error(`Unknown component <ui-${tag.name}>`);
        const replacement = handler(tag.attrs, '');
        current = current.slice(0, tag.start) + replacement + current.slice(tag.end);
        resolvedAny = true;
        break;
      }

      if (!tag.isClose) {
        stack.push(tag);
        pos = tag.end;
      } else {
        const open = stack.pop();
        if (!open || open.name !== tag.name) {
          throw new Error(
            `Mismatched closing tag </ui-${tag.name}> (expected ${open ? `</ui-${open.name}>` : 'none'})`
          );
        }
        // Only render innermost pairs first (when inner content has no unresolved <ui- tags)
        const inner = current.slice(open.end, tag.start);
        if (!/<\/?ui-[a-z0-9-]+\b/.test(inner)) {
          const handler = registry[open.name];
          if (!handler) throw new Error(`Unknown component <ui-${open.name}>`);
          const replacement = handler(open.attrs, inner);
          current = current.slice(0, open.start) + replacement + current.slice(tag.end);
          resolvedAny = true;
          break;
        }
        pos = tag.end;
      }
    }

    if (stack.length > 0 && !resolvedAny) {
      throw new Error(`Unclosed <ui-${stack[stack.length - 1].name}> tag`);
    }
    if (!resolvedAny) break;
  }
  return current;
}

export { parseAttributes, findNextTag, renderTemplate };
