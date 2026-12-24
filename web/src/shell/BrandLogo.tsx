// The Notebook line: a line of days rising across graph paper to today's dot, all in the main colour. web/public/icon.svg is the same mark
// on its tile. The header draws it, and so do the small previews on the Settings tab.

export function BrandLogo() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="12"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        opacity=".9"
      />
      <path
        d="M16 8V56M28 8V56M40 8V56M52 8V56M8 16H56M8 28H56M8 40H56M8 52H56"
        stroke="currentColor"
        strokeWidth="1"
        opacity=".14"
      />
      <polyline
        points="12,44 20,38 27,41 34,29 41,33 50,20"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="20" r="5" style={{ fill: 'var(--main)' }} />
    </svg>
  );
}
