// ─── ICON ────────────────────────────────────────────────────────────────────
// Line icons from lucide-react, looked up by name. An unknown name renders
// nothing instead of crashing the page.
//   <Icon name="Stethoscope" size={18} />
import * as Lucide from "lucide-react";

export default function Icon({ name, size = 18, strokeWidth = 1.9, style, ...rest }) {
  const Cmp = Lucide[name];
  if (!Cmp) return null;
  return <Cmp size={size} strokeWidth={strokeWidth} style={{ flexShrink: 0, ...style }} aria-hidden="true" {...rest} />;
}
