// Assemble each legacy screen as ordinary DOM. The view factory owns its
// markup and scripts, while the shell provides navigation and mock data.
export function adjustableStyles(css) {
  return css.replace(/([;{]\s*)(font-size|gap|column-gap|row-gap|border-radius)\s*:\s*([^;{}]+)/g,
    (full, prefix, property, value) => {
      const token = property === 'font-size' ? 'font-scale' :
        property === 'border-radius' ? 'radius-scale' : 'spacing-scale';
      if (!/^[-.0-9pxemr% /!important]+$/i.test(value.trim())) return full;
      return prefix + property + ':' + value.replace(/(\d*\.?\d+px)(?=\b)/g,
        length => `calc(${length} * var(--ng-style-${token}, 1))`);
    });
}

export function scopeStyles(css, name) {
  const rules = css.replace(/([^{}]+)\{/g, (match, selector) => {
    const header = selector.replace(/\/\*[\s\S]*?\*\//g, '').trimStart();
    if (header.startsWith('@')) return match;
    return selector
      .replace(/(^|[\s,(>+~])(?::root|html)(?=[\s.#:[,>+~)]|$)/g, '$1:scope')
      .replace(/(^|[\s,(>+~])body(?=[\s.#:[,>+~)]|$)/g, '$1.ng-view-body')
      .replace(/#([a-zA-Z_][\w-]*)/g, ':is(#$1,[data-view-id="$1"])') + '{';
  });
  return `@scope ([data-ui="${name}"]) to ([data-ui]) {\n${adjustableStyles(rules).replace(/(-?\d*\.?\d+)(vh|vw)\b/g, (_, value, unit) => value + (unit === 'vh' ? 'cqh' : 'cqw'))}\n}`;
}

export function compileScreen(html, name) {
  const trimLines = text => text.replace(/[ \t]+$/gm, '');
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  if (!body) throw new Error('Missing screen body: ' + name);
  const styles = Array.from(html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi), match => match[1]).join('\n');
  const scripts = Array.from(body[1].matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi), match => match[1]);
  const markup = body[1].replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const data = JSON.stringify(markup).replace(/</g, '\\u003c');
  const source = scripts.join('\n;\n').replace(/<\/script/gi, '<\\/script');
  return `<style>${scopeStyles(trimLines(styles), name)}</style>
<script>
registerMockView(${JSON.stringify(name)}, ${data}, function (view) {
  const { document, window, parent, mountCalendar, localPoint, ResizeObserver, MutationObserver, setTimeout, requestAnimationFrame } = view;
${trimLines(source)}
});
</script>`;
}
