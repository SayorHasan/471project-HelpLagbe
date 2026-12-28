// Keep legacy component colors as the light fallback. Only map literal
// surface, border and text colors. Do not alter assets, maps or charts.
function token(prop, value) {
  const hex = value.toLowerCase()==="white" ? "ffffff" : value.slice(1);
  const rgb = hex.length===3 ? [...hex].map(c=>parseInt(c+c,16))
    : hex.match(/../g).map(c=>parseInt(c,16));
  const [r,g,b] = rgb;
  const min = Math.min(...rgb), max = Math.max(...rgb);
  if (prop==="color") {
    if (min>155 || max>215 && min>130) return;
    if (max-min>65) {
      if (r===max) return g>b+30 ? "warm" : "link";
      return g>=b-12 ? "teal" : "blue";
    }
    return min<70 ? "body" : "secondary";
  }
  if (prop.startsWith("border")) return min>160 ? "line" : undefined;
  if (min<180) return;
  if (r>b+12 && g>b+5) return "warning";
  if (r>g+9) return "selected";
  if (g>r+10 && g>=b-3) return "positive";
  return min>250 ? "surface" : "muted";
}

export default {
  postcssPlugin:"helplagbe-night-colors",
  Once(root) {
    const file = root.source?.input.file?.replaceAll(String.fromCharCode(92),"/") || "";
    if (!file.includes("/src/") || file.includes("node_modules") || file.endsWith("/features.css")) return;
    root.walkDecls(/^(background(-color)?|color|border(-(top|right|bottom|left))?(-color)?)$/,rule=>{
      if (rule.prop==="color" && rule.value==="var(--accent-primary)") {
        rule.value="var(--night-link, var(--accent-primary))";
      }
      if (/url\(|gradient\(|var\(/.test(rule.value)) return;
      rule.value = rule.value.replace(/#[a-f0-9]{6}\b|#[a-f0-9]{3}\b|\bwhite\b/gi, literal=>{
        const name = token(rule.prop,literal);
        return name ? "var(--night-"+name+", "+literal+")" : literal;
      });
    });
  },
};
