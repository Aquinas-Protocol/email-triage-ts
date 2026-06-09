// components.jsx — shared UI primitives for the triage dashboard
const { useState, useEffect, useRef } = React;

// ---- Button -------------------------------------------------------------
function Button({ variant = "default", size = "md", icon: IconC, children, ...rest }) {
  const base = {
    display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer",
    fontFamily: "inherit", fontWeight: 600, borderRadius: 9,
    border: "1px solid transparent", whiteSpace: "nowrap",
    transition: "background .14s, border-color .14s, box-shadow .14s, transform .04s",
    lineHeight: 1,
  };
  const sizes = {
    sm: { fontSize: 12.5, padding: "7px 11px" },
    md: { fontSize: 13.5, padding: "9px 14px" },
    lg: { fontSize: 14.5, padding: "12px 18px" },
  };
  const variants = {
    primary: { background: "var(--accent)", color: "var(--accent-ink)", boxShadow: "0 1px 2px rgba(0,0,0,.12), inset 0 1px 0 rgba(255,255,255,.18)" },
    danger:  { background: "var(--danger)", color: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,.12)" },
    safe:    { background: "var(--safe)", color: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,.1)" },
    default: { background: "var(--surface)", color: "var(--ink)", borderColor: "var(--line)", boxShadow: "0 1px 1px rgba(20,18,16,.03)" },
    ghost:   { background: "transparent", color: "var(--ink-soft)" },
    quiet:   { background: "var(--chip)", color: "var(--ink)", borderColor: "var(--line)" },
  };
  return (
    <button className={"btn btn-" + variant} style={{ ...base, ...sizes[size], ...variants[variant] }} {...rest}>
      {IconC ? <IconC size={size === "sm" ? 15 : 16} /> : null}
      {children}
    </button>
  );
}

// ---- Checkbox -----------------------------------------------------------
function Check({ checked, indeterminate, onChange, size = 18 }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate && !checked; }, [indeterminate, checked]);
  return (
    <span
      role="checkbox" aria-checked={checked} tabIndex={0}
      onClick={(e) => { e.stopPropagation(); onChange && onChange(!checked); }}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onChange && onChange(!checked); } }}
      style={{
        width: size, height: size, borderRadius: 6, display: "grid", placeItems: "center",
        cursor: "pointer", flexShrink: 0,
        border: "1.5px solid " + (checked || indeterminate ? "var(--accent)" : "var(--line-strong)"),
        background: checked || indeterminate ? "var(--accent)" : "var(--surface)",
        color: "var(--accent-ink)", transition: "background .12s, border-color .12s",
      }}>
      {checked ? <I.Check size={size - 5} stroke={2.6} /> : indeterminate ? <span style={{ width: 8, height: 2, background: "var(--accent-ink)", borderRadius: 2 }} /> : null}
    </span>
  );
}

// ---- Avatar (initials placeholder) -------------------------------------
function Avatar({ name, size = 34 }) {
  const initials = name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return (
    <span style={{
      width: size, height: size, borderRadius: 9, flexShrink: 0,
      display: "grid", placeItems: "center", fontSize: size * 0.38, fontWeight: 700,
      letterSpacing: ".3px",
      color: `oklch(0.42 0.09 ${h})`, background: `oklch(0.93 0.035 ${h})`,
      border: `1px solid oklch(0.88 0.04 ${h})`,
    }}>{initials}</span>
  );
}

// ---- Reason chip --------------------------------------------------------
function Chip({ children, tone = "neutral" }) {
  const tones = {
    neutral: { background: "var(--chip)", color: "var(--ink-soft)", border: "1px solid var(--line)" },
    hot: { background: "var(--danger-wash)", color: "var(--danger-text)", border: "1px solid var(--danger-line)" },
  };
  return (
    <span style={{
      ...tones[tone], fontSize: 11.5, fontWeight: 600, padding: "3px 8px",
      borderRadius: 6, lineHeight: 1.3, whiteSpace: "nowrap",
    }}>{children}</span>
  );
}

// ---- Confidence display (3 styles via tweak) ---------------------------
function scoreColor(s) {
  // map 50..100 -> green..red via oklch hue
  const t = Math.max(0, Math.min(1, (s - 50) / 50));
  const hue = 145 - t * 120; // 145 (green) -> 25 (red)
  return `oklch(0.62 0.16 ${hue})`;
}
function Confidence({ score, style = "bar" }) {
  const col = scoreColor(score);
  if (style === "badge") {
    return (
      <span style={{
        fontFamily: "var(--mono)", fontSize: 12.5, fontWeight: 600, padding: "4px 9px",
        borderRadius: 7, color: col, background: col.replace("0.62", "0.96").replace("0.16", "0.05"),
        border: "1px solid " + col.replace("0.62", "0.88").replace("0.16", "0.07"),
      }}>{score}%</span>
    );
  }
  if (style === "dots") {
    const n = Math.round(score / 20);
    return (
      <span style={{ display: "inline-flex", gap: 3, alignItems: "center" }}>
        {[0,1,2,3,4].map((i) => (
          <span key={i} style={{ width: 7, height: 7, borderRadius: 99, background: i < n ? col : "var(--line-strong)" }} />
        ))}
        <span style={{ fontFamily: "var(--mono)", fontSize: 11.5, color: "var(--ink-faint)", marginLeft: 4 }}>{score}</span>
      </span>
    );
  }
  // bar (default)
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4, width: 96 }}>
      <span style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-faint)" }}>
        <span style={{ color: col, fontWeight: 600 }}>{score}%</span>
      </span>
      <span style={{ height: 5, borderRadius: 99, background: "var(--track)", overflow: "hidden" }}>
        <span style={{ display: "block", height: "100%", width: score + "%", background: col, borderRadius: 99 }} />
      </span>
    </span>
  );
}

// ---- Modal / Drawer shells ---------------------------------------------
function Overlay({ onClose, children, align = "center" }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 60, background: "rgba(28,24,20,.38)",
      display: "flex",
      alignItems: align === "center" ? "center" : "stretch",
      justifyContent: align === "right" ? "flex-end" : "center",
      padding: align === "center" ? 24 : 0, animation: "fade .16s ease",
    }}>
      {children}
    </div>
  );
}

function Modal({ title, subtitle, icon: IconC, onClose, children, footer, width = 540 }) {
  return (
    <Overlay onClose={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width, maxWidth: "100%", maxHeight: "90vh", display: "flex", flexDirection: "column",
        background: "var(--surface)", borderRadius: 16, border: "1px solid var(--line)",
        boxShadow: "0 24px 60px -16px rgba(28,24,20,.34)", animation: "pop .18s cubic-bezier(.2,.9,.3,1.2)",
        overflow: "hidden",
      }}>
        <div style={{ display: "flex", gap: 13, alignItems: "flex-start", padding: "20px 22px 16px" }}>
          {IconC ? (
            <span style={{ width: 38, height: 38, borderRadius: 10, display: "grid", placeItems: "center", background: "var(--accent-wash)", color: "var(--accent)", flexShrink: 0 }}>
              <IconC size={19} />
            </span>
          ) : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", letterSpacing: "-.01em" }}>{title}</div>
            {subtitle ? <div style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 3, lineHeight: 1.4 }}>{subtitle}</div> : null}
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--ink-faint)", padding: 4, borderRadius: 6, display: "grid", placeItems: "center" }}>
            <I.Close size={18} />
          </button>
        </div>
        <div style={{ padding: "4px 22px 20px", overflowY: "auto" }}>{children}</div>
        {footer ? <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, padding: "14px 22px", borderTop: "1px solid var(--line)", background: "var(--canvas)" }}>{footer}</div> : null}
      </div>
    </Overlay>
  );
}

// ---- Toast --------------------------------------------------------------
function Toast({ toast, onUndo }) {
  if (!toast) return null;
  return (
    <div style={{
      position: "fixed", bottom: 22, left: "50%", transform: "translateX(-50%)", zIndex: 80,
      display: "flex", alignItems: "center", gap: 14, padding: "11px 12px 11px 16px",
      background: "var(--ink)", color: "var(--canvas)", borderRadius: 12,
      boxShadow: "0 16px 40px -10px rgba(28,24,20,.45)", animation: "slideup .22s cubic-bezier(.2,.9,.3,1.2)",
      fontSize: 13.5, fontWeight: 500,
    }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
        <span style={{ width: 18, height: 18, borderRadius: 99, background: "var(--safe)", display: "grid", placeItems: "center", color: "#fff" }}><I.Check size={12} stroke={3} /></span>
        {toast.msg}
      </span>
      {toast.undo ? (
        <button onClick={onUndo} style={{ background: "rgba(255,255,255,.12)", color: "var(--canvas)", border: "none", borderRadius: 7, padding: "6px 11px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", display: "inline-flex", gap: 6, alignItems: "center" }}>
          <I.Undo size={14} /> Undo
        </button>
      ) : null}
    </div>
  );
}

// ---- Labeled field helper ----------------------------------------------
function Field({ label, hint, children }) {
  return (
    <label style={{ display: "block", marginBottom: 15 }}>
      <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "var(--ink)", marginBottom: 6 }}>{label}</span>
      {children}
      {hint ? <span style={{ display: "block", fontSize: 12, color: "var(--ink-faint)", marginTop: 5, lineHeight: 1.4 }}>{hint}</span> : null}
    </label>
  );
}
const inputStyle = {
  width: "100%", padding: "9px 11px", borderRadius: 9, border: "1px solid var(--line-strong)",
  background: "var(--surface)", color: "var(--ink)", fontFamily: "inherit", fontSize: 13.5, outline: "none",
};

Object.assign(window, { Button, Check, Avatar, Chip, Confidence, scoreColor, Modal, Overlay, Toast, Field, inputStyle });
