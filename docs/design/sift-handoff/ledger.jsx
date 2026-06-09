// ledger.jsx — live streaming "SSE" event ledger (simulated EventSource)
const { useState: useStateL, useEffect: useEffectL, useRef: useRefL } = React;

const EVENT_META = {
  scan:  { color: "var(--ink-faint)", label: "SCAN" },
  flag:  { color: "var(--danger)",    label: "FLAG" },
  rule:  { color: "var(--accent)",    label: "RULE" },
  allow: { color: "var(--safe)",      label: "ALLOW" },
  cull:  { color: "var(--danger)",    label: "CULL" },
};

function nowClock() {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

// A tiny pub/sub so the dashboard can push real events (deletions) into the ledger.
const LedgerBus = (() => {
  const subs = new Set();
  return {
    push: (evt) => subs.forEach((fn) => fn(evt)),
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
  };
})();

function Ledger({ open, onClose, paused, setPaused }) {
  const [events, setEvents] = useStateL(() =>
    SEED_EVENTS.map((e, i) => ({
      id: "seed" + i, kind: e.kind, msg: e.msg,
      clock: new Date(Date.now() - e.ago * 60000).toTimeString().slice(0, 8),
    }))
  );
  const [count, setCount] = useStateL(0);
  const bodyRef = useRefL(null);
  const pausedRef = useRefL(paused);
  pausedRef.current = paused;

  // Simulated server-sent stream
  useEffectL(() => {
    let t;
    const tick = () => {
      const delay = 2200 + Math.random() * 3200;
      t = setTimeout(() => {
        if (!pausedRef.current) {
          const tpl = STREAM_TEMPLATES[Math.floor(Math.random() * STREAM_TEMPLATES.length)];
          const id = "msg_" + (1000 + Math.floor(Math.random() * 14));
          const score = 50 + Math.floor(Math.random() * 50);
          const reasons = ["high-risk TLD", "credential phishing", "advance-fee scam", "spoofed brand", "urgency language", "bulk mailer"];
          const domains = ["daily-btc-doubler.biz", "secure-bank-verify.co", "amzn-giftcard-reward.shop"];
          const msg = tpl.msg
            .replace("{id}", id)
            .replace("{score}", score)
            .replace("{reason}", reasons[Math.floor(Math.random() * reasons.length)])
            .replace("{domain}", domains[Math.floor(Math.random() * domains.length)]);
          pushEvent({ kind: tpl.kind, msg });
        }
        tick();
      }, delay);
    };
    tick();
    return () => clearTimeout(t);
  }, []);

  const pushEvent = (evt) => {
    setEvents((prev) => [{ id: "e" + Date.now() + Math.random(), clock: nowClock(), ...evt }, ...prev].slice(0, 80));
    setCount((c) => c + 1);
  };

  // External events (deletions etc.)
  useEffectL(() => LedgerBus.subscribe(pushEvent), []);

  return (
    <div aria-hidden={!open} style={{
      position: "fixed", top: 0, right: 0, bottom: 0, width: 392, maxWidth: "92vw", zIndex: 50,
      background: "var(--surface)", borderLeft: "1px solid var(--line)",
      boxShadow: open ? "-20px 0 50px -24px rgba(28,24,20,.3)" : "none",
      transform: open ? "translateX(0)" : "translateX(100%)",
      transition: "transform .26s cubic-bezier(.3,.9,.3,1)", display: "flex", flexDirection: "column",
    }}>
      {/* header */}
      <div style={{ padding: "16px 18px 14px", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 36, height: 36, borderRadius: 10, background: "var(--ink)", color: "var(--canvas)", display: "grid", placeItems: "center", flexShrink: 0 }}>
          <I.Activity size={18} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>SSE Ledger</span>
            <LiveDot paused={paused} />
          </div>
          <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-faint)", marginTop: 2 }}>
            GET /events · {paused ? "paused" : "streaming"} · {count} rx
          </div>
        </div>
        <button title={paused ? "Resume" : "Pause"} onClick={() => setPaused(!paused)} style={iconBtn}>
          {paused ? <I.Play size={15} /> : <I.Pause size={15} />}
        </button>
        <button title="Close" onClick={onClose} style={iconBtn}><I.Close size={17} /></button>
      </div>

      {/* stream */}
      <div ref={bodyRef} style={{ flex: 1, overflowY: "auto", padding: "8px 0", display: "flex", flexDirection: "column" }}>
        {events.map((e, i) => {
          const meta = EVENT_META[e.kind] || EVENT_META.scan;
          return (
            <div key={e.id} className="ledger-row" style={{
              display: "flex", gap: 11, padding: "9px 18px", alignItems: "flex-start",
              animation: i === 0 ? "ledgerIn .3s ease" : "none",
              borderBottom: "1px solid var(--line-faint)",
            }}>
              <span style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--ink-faint)", paddingTop: 2, flexShrink: 0, width: 52 }}>{e.clock}</span>
              <span style={{ marginTop: 4, width: 7, height: 7, borderRadius: 99, background: meta.color, flexShrink: 0, boxShadow: i === 0 ? "0 0 0 3px " + meta.color.replace(")", " / .16)").replace("var(--", "var(--") : "none" }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontFamily: "var(--mono)", fontSize: 10, fontWeight: 700, letterSpacing: ".06em", color: meta.color, display: "block", marginBottom: 2 }}>{meta.label}</span>
                <span style={{ fontSize: 12.5, color: "var(--ink)", lineHeight: 1.4, wordBreak: "break-word" }}>{e.msg}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ padding: "10px 18px", borderTop: "1px solid var(--line)", fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--ink-faint)", display: "flex", justifyContent: "space-between" }}>
        <span>event-stream · keep-alive</span>
        <span>retry: 3000ms</span>
      </div>
    </div>
  );
}

function LiveDot({ paused }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontFamily: "var(--mono)", fontSize: 10, fontWeight: 700, letterSpacing: ".08em", color: paused ? "var(--ink-faint)" : "var(--safe)" }}>
      <span style={{ position: "relative", width: 7, height: 7 }}>
        <span style={{ position: "absolute", inset: 0, borderRadius: 99, background: paused ? "var(--ink-faint)" : "var(--safe)" }} />
        {!paused ? <span style={{ position: "absolute", inset: 0, borderRadius: 99, background: "var(--safe)", animation: "ping 1.6s ease-out infinite" }} /> : null}
      </span>
      {paused ? "PAUSED" : "LIVE"}
    </span>
  );
}

const iconBtn = {
  width: 32, height: 32, borderRadius: 8, border: "1px solid var(--line)", background: "var(--surface)",
  color: "var(--ink-soft)", cursor: "pointer", display: "grid", placeItems: "center", flexShrink: 0,
};

Object.assign(window, { Ledger, LedgerBus });
