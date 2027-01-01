import { useState } from 'react';
import { Bot, ChevronDown, ChevronRight, Crown, Trophy, UsersRound } from 'lucide-react';
import { summarizeHoldings, type HoldingGroup, type LeaderboardEntry } from '../leaderboard';

function HoldingChips({ groups }: { groups: HoldingGroup[] }) {
  if (!groups.length) return <span className="holding-empty">none</span>;
  return <>{groups.map((group) => <span className="holding-chip" key={group.name} title={`${group.count} × ${group.name}${group.value > 0 ? ` ($${group.value}M each)` : ''} = $${group.total}M`}>
    <b>{group.name}</b>
    {group.count > 1 && <em>×{group.count}</em>}
    {group.total > 0 && <span>${group.total}M</span>}
  </span>)}</>;
}

function HoldingRow({ label, total, groups }: { label: string; total: number; groups: HoldingGroup[] }) {
  return <div className="holding-row">
    <div className="holding-label"><span>{label}</span><b>${total}M</b></div>
    <div className="holding-chips"><HoldingChips groups={groups} /></div>
  </div>;
}

export function LeaderboardPanel({ entries, limit = 5, title = 'BIGGEST WINS' }: {
  entries: LeaderboardEntry[];
  limit?: number;
  title?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const top = entries.slice(0, limit);
  return (
    <div className="leaderboard">
      <div className="leaderboard-heading"><span className="eyebrow">{title}</span><span>{entries.length} recorded</span></div>
      {top.length === 0
        ? <p className="leaderboard-empty">No wins recorded yet. Finish a game and the biggest ones will be kept here.</p>
        : <ol className="leaderboard-list">
            {top.map((entry, index) => {
              const expanded = open === entry.id;
              const roster = entry.roster ?? [];
              const bots = roster.filter((player) => player.isBot).length;
              const holdings = summarizeHoldings(entry.cards);
              return (
                <li className={`leaderboard-row ${expanded ? 'leaderboard-row-open' : ''}`} key={entry.id}>
                  <button className="leaderboard-main" onClick={() => setOpen(expanded ? null : entry.id)} aria-expanded={expanded}>
                    <span className="leaderboard-rank">{index === 0 ? <Trophy size={13} /> : index + 1}</span>
                    <span className="leaderboard-name">{entry.name}</span>
                    <span className="leaderboard-meta">{entry.sets} sets · {entry.players} {entry.players === 1 ? 'player' : 'players'}{bots ? ` · ${bots} bot${bots === 1 ? '' : 's'}` : ''} · {new Date(entry.at).toLocaleDateString()}</span>
                    <span className="leaderboard-value">${entry.value}M</span>
                    {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  {expanded && <div className="leaderboard-cards">
                    <div className="holding-summary">
                      <HoldingRow label="BANK" total={entry.bank} groups={holdings.bank} />
                      <HoldingRow label="PROPERTIES" total={entry.properties} groups={holdings.properties} />
                      <HoldingRow label="ACTIONS & IMPROVEMENTS" total={entry.improvements} groups={holdings.actions} />
                    </div>
                    {roster.length > 0 && <ul className="leaderboard-roster">
                      {roster.map((player) => <li key={player.name} className={player.isWinner ? 'roster-winner' : ''}>
                        <span className="roster-name">{player.isWinner ? <Crown size={11} /> : player.isBot ? <Bot size={11} /> : <UsersRound size={11} />}{player.name}</span>
                        <span className="roster-tag">{player.isWinner ? 'Winner' : player.isBot ? 'Bot' : 'Player'}</span>
                        <span className="roster-value">${player.value}M</span>
                      </li>)}
                    </ul>}
                  </div>}
                </li>
              );
            })}
          </ol>}
    </div>
  );
}
