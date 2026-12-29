import { useState } from "react";
import { AudioLines, Check, Clock3, Copy, Trash2 } from "lucide-react";

export function PageHeader({ eyebrow, title, description, action }) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

export function StatCard({ icon: Icon, label, value, note, color, period = "ALL TIME" }) {
  return <div className="stat-card"><div className="stat-top"><span className={`stat-icon ${color}`}><Icon size={18} /></span><span className="stat-period">{period}</span></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-note">{note}</div></div>;
}

export function RecentItem({ item, onDelete }) {
  const [copied, setCopied] = useState(false);
  const wordCount = item.text.trim().split(/\s+/).filter(Boolean).length;
  const copy = () => {
    navigator.clipboard?.writeText(item.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <div className="recent-item">
      <div className="translation-glyph"><AudioLines size={17} /></div>
      <div className="translation-copy">
        <strong>{item.text}</strong>
        <small><Clock3 size={12} />{formatDate(item.created_at)}</small>
      </div>
      <button className={`icon-btn copy-btn ${copied ? "copy-done" : ""}`} onClick={copy} aria-label="Copy translation">
        {copied ? <Check size={15} /> : <Copy size={15} />}
      </button>
      {onDelete && <button className="icon-btn delete-btn" onClick={() => onDelete(item.id)} aria-label="Delete translation"><Trash2 size={16} /></button>}
      <span className="entry-count">{wordCount} {wordCount === 1 ? "word" : "words"}</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={20} /></span><strong>{title}</strong><p>{body}</p></div>;
}

export function ConfusionMatrix({ classes, matrix }) {
  const max = Math.max(1, ...matrix.flat());
  return <div className="matrix-scroll"><table className="confusion-table"><caption>Rows are actual labels; columns are predicted labels. Cell values are sample counts.</caption><thead><tr><th scope="col">ACTUAL / PREDICTED</th>{classes.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{matrix.map((row, rowIndex) => <tr key={classes[rowIndex]}><th scope="row">{classes[rowIndex]}</th>{row.map((count, columnIndex) => <td key={`${rowIndex}-${columnIndex}`} title={`${classes[rowIndex]} predicted as ${classes[columnIndex]}: ${count}`}><span style={{ backgroundColor: `rgba(103, 88, 216, ${count ? 0.12 + (count / max) * 0.76 : 0.025})` }}>{count}</span></td>)}</tr>)}</tbody></table></div>;
}

/** Horizontal bar chart of letter frequencies from history entries. */
export function LetterFrequencyChart({ history }) {
  if (!history.length) return null;
  const counts = {};
  for (const entry of history) {
    for (const ch of entry.text.toUpperCase()) {
      if (ch >= "A" && ch <= "Z") counts[ch] = (counts[ch] || 0) + 1;
    }
  }
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (!sorted.length) return null;
  const max = sorted[0][1];
  return (
    <div className="freq-chart">
      <div className="freq-title">Top letters in your translations</div>
      {sorted.map(([letter, count]) => (
        <div className="freq-row" key={letter}>
          <span className="freq-label">{letter}</span>
          <div className="freq-track">
            <div className="freq-bar" style={{ width: `${(count / max) * 100}%` }} />
          </div>
          <span className="freq-count">{count}</span>
        </div>
      ))}
    </div>
  );
}

/** SVG arc confidence ring — 0–1 value → filled arc. */
export function ConfidenceRing({ value = 0, size = 110 }) {
  const r = 42;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, value)) * circumference * 0.75;
  const rotation = -225;
  const hue = Math.round(value * 120); // red → green
  return (
    <svg width={size} height={size} className="conf-ring" aria-hidden="true">
      <circle cx={cx} cy={cy} r={r} className="conf-ring-track" strokeDasharray={`${circumference * 0.75} ${circumference}`} strokeDashoffset={0} transform={`rotate(${rotation} ${cx} ${cy})`} />
      <circle cx={cx} cy={cy} r={r} className="conf-ring-fill" stroke={`hsl(${hue},72%,52%)`} strokeDasharray={`${filled} ${circumference}`} strokeDashoffset={0} transform={`rotate(${rotation} ${cx} ${cy})`} style={{ transition: "stroke-dasharray .35s ease, stroke .35s ease" }} />
      <text x={cx} y={cy + 5} className="conf-ring-text" textAnchor="middle">{Math.round(value * 100)}%</text>
    </svg>
  );
}

export function formatNumber(value) {
  return value == null ? "—" : new Intl.NumberFormat().format(value);
}

export function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** Compute the current login streak in days from an array of history entries. */
export function computeStreak(history) {
  if (!history.length) return 0;
  const days = new Set(history.map((e) => new Date(e.created_at).toDateString()));
  const today = new Date();
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (days.has(d.toDateString())) streak++;
    else if (i > 0) break;
  }
  return streak;
}

