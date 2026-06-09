// icons.jsx — minimal line-icon set (stroke-based, currentColor)
const Icon = ({ d, size = 18, stroke = 1.75, fill = "none", style, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill}
       stroke="currentColor" strokeWidth={stroke} strokeLinecap="round"
       strokeLinejoin="round" style={{ flexShrink: 0, ...style }}>
    {d ? <path d={d} /> : children}
  </svg>
);

const I = {
  Shield: (p) => <Icon {...p} d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />,
  Mail: (p) => <Icon {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></Icon>,
  Inbox: (p) => <Icon {...p}><path d="M4 13l2.5-7h11L20 13" /><path d="M4 13v5a1 1 0 001 1h14a1 1 0 001-1v-5" /><path d="M4 13h4l1.5 2.5h5L16 13h4" /></Icon>,
  Check: (p) => <Icon {...p} d="M5 12.5l4.5 4.5L19 7" />,
  Trash: (p) => <Icon {...p}><path d="M4 7h16" /><path d="M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2" /><path d="M6 7l1 12a1 1 0 001 1h8a1 1 0 001-1l1-12" /><path d="M10 11v6M14 11v6" /></Icon>,
  Plug: (p) => <Icon {...p}><path d="M9 3v5M15 3v5" /><path d="M6 8h12v3a6 6 0 01-12 0V8z" /><path d="M12 17v4" /></Icon>,
  Flag: (p) => <Icon {...p}><path d="M6 21V4" /><path d="M6 4h11l-2 3.5L17 11H6" /></Icon>,
  Clock: (p) => <Icon {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Icon>,
  Activity: (p) => <Icon {...p} d="M3 12h3.5l2.5-7 4 14 2.5-7H21" />,
  Sort: (p) => <Icon {...p}><path d="M7 5v14M7 5l-3 3M7 5l3 3" /><path d="M17 19V5M17 19l-3-3M17 19l3-3" /></Icon>,
  Chevron: (p) => <Icon {...p} d="M9 6l6 6-6 6" />,
  Close: (p) => <Icon {...p} d="M6 6l12 12M18 6L6 18" />,
  Search: (p) => <Icon {...p}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-3.5-3.5" /></Icon>,
  Bolt: (p) => <Icon {...p} d="M13 3L5 13h6l-1 8 8-10h-6l1-8z" />,
  Dot: (p) => <Icon {...p} fill="currentColor" stroke="none"><circle cx="12" cy="12" r="5" /></Icon>,
  Pause: (p) => <Icon {...p}><rect x="7" y="5" width="3.5" height="14" rx="1" /><rect x="13.5" y="5" width="3.5" height="14" rx="1" /></Icon>,
  Play: (p) => <Icon {...p} fill="currentColor" stroke="none" d="M7 5l12 7-12 7z" />,
  Undo: (p) => <Icon {...p}><path d="M9 7L4 12l5 5" /><path d="M4 12h11a5 5 0 015 5v0" /></Icon>,
  Settings: (p) => <Icon {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3v2.5M12 18.5V21M21 12h-2.5M5.5 12H3M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8M18.4 18.4l-1.8-1.8M7.4 7.4L5.6 5.6" /></Icon>,
  Archive: (p) => <Icon {...p}><rect x="3.5" y="4.5" width="17" height="4" rx="1" /><path d="M5 8.5V19a1 1 0 001 1h12a1 1 0 001-1V8.5" /><path d="M10 12h4" /></Icon>,
};

window.I = I;
