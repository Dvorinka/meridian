import { useState } from "react";

interface Share { canonical: string; share: number }

/** A hundred people, one dot each. Groups fill in order of popularity; your answer's group is lit in the mode colour. */
export default function CrowdGrid({ answers, mine, rarity }: { answers: Share[]; mine: string | null; rarity: boolean }) {
  const [hover, setHover] = useState<string | null>(null);
  const sorted = [...answers].sort((a, b) => b.share - a.share);
  const counts = sorted.map((a) => Math.round(a.share * 100));
  let over = counts.reduce((s, c) => s + c, 0) - 100;
  for (let k = 0; over > 0 && k < counts.length; k++) { const cut = Math.min(over, counts[k] - 1); counts[k] -= cut; over -= cut; }
  const other = Math.max(0, 100 - counts.reduce((s, c) => s + c, 0));
  const groups = [...sorted.map((a, k) => ({ name: a.canonical, n: counts[k], share: a.share })), ...(other ? [{ name: "Other answers", n: other, share: other / 100 }] : [])];
  const dots: { g: string; k: number }[] = [];
  groups.forEach((g, k) => { for (let i = 0; i < g.n; i++) dots.push({ g: g.name, k }); });

  const tone = (name: string, k: number) => {
    if (name === mine) return { background: "var(--mode)", opacity: 1 };
    if (name === "Other answers") return { background: "var(--line-strong)", opacity: 0.7 };
    return { background: "var(--ink-2)", opacity: Math.max(0.18, 0.72 - k * 0.14) };
  };

  return (
    <div className="grid items-start gap-6 sm:grid-cols-[auto_1fr] sm:gap-10" data-testid="crowd-grid">
      <div className="grid w-fit grid-cols-10 gap-[5px] sm:gap-1.5" role="img" aria-label={`Answer distribution: ${groups.map((g) => `${g.name} ${g.n}%`).join(", ")}`}>
        {dots.map((d, i) => (
          <span key={i} className="reveal-in block size-[18px] rounded-full transition-transform duration-200 sm:size-5"
            style={{ ...tone(d.g, d.k), animationDelay: `${i * 9}ms`, transform: hover && hover !== d.g ? "scale(.55)" : undefined }} />
        ))}
      </div>
      <ul className="min-w-0 space-y-1" onMouseLeave={() => setHover(null)}>
        {groups.map((g, k) => (
          <li key={g.name} onMouseEnter={() => setHover(g.name)} className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-2)]">
            <span className="size-3 shrink-0 rounded-full" style={tone(g.name, k)} />
            <span className={`min-w-0 flex-1 truncate ${g.name === mine ? "font-semibold" : ""}`}>{g.name}</span>
            {g.name === mine && <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: "var(--mode)", color: "var(--on-mode)" }}>You</span>}
            <span className="tnum w-10 text-right text-[var(--muted)]">{Math.round(g.share * 100)}%</span>
          </li>
        ))}
        <li className="px-2 pt-2 text-sm text-[var(--muted)]">One dot is one in a hundred answers, from a seeded baseline survey; live answers are added as people play. {rarity ? "In Rarity, the smaller your group, the more you score." : "In Majority, the bigger your group, the more you score."}</li>
      </ul>
    </div>
  );
}
