import { useState } from 'react';
import { Bot, ChevronDown, ChevronRight, Crown, Trophy, UsersRound } from 'lucide-react';
import type { LeaderboardEntry } from '../leaderboard';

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
                    <span className="leaderboard-breakdown">Bank ${entry.bank}M · Properties ${entry.properties}M · Improvements ${entry.improvements}M</span>
                    <div className="leaderboard-card-list">{entry.cards.length ? entry.cards.map((card, cardIndex) => <span key={`${card.name}-${cardIndex}`}>{card.name}{card.value > 0 ? ` $${card.value}M` : ''}</span>) : <span>No cards on the table.</span>}</div>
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
