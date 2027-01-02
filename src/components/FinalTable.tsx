import { useState } from 'react';
import { ChevronDown, ChevronRight, Crown } from 'lucide-react';
import { PROPERTIES } from '../game/constants';
import { completeSets } from '../game/engine';
import { winValue } from '../leaderboard';
import type { Card, GameState, Player } from '../game/types';
import { CardView } from './CardView';

type Group = { label: string; cards: Card[]; improvements?: Card[] };

function groupsOf(player: Player): Group[] {
  const groups: Group[] = [];
  if (player.bank.length) groups.push({ label: 'BANK', cards: player.bank });
  for (const set of player.properties) {
    // House and Hotel stay separate so they can be stacked under each other.
    const improvements = [...(set.house ? [set.house] : []), ...(set.hotel ? [set.hotel] : [])];
    groups.push({ label: PROPERTIES[set.color].name.toUpperCase(), cards: set.cards, improvements });
  }
  if (player.hand.length) groups.push({ label: 'HAND', cards: player.hand });
  return groups;
}

/** The final table: every player's actual cards, so a result can be reviewed. */
export function FinalTable({ game }: { game: GameState }) {
  const [open, setOpen] = useState<string[]>(() => (game.winnerId ? [game.winnerId] : []));
  const toggle = (id: string) => setOpen((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  const allOpen = open.length >= game.players.length;
  return (
    <div className="final-table">
      <div className="final-table-heading">
        <span className="eyebrow">FINAL TABLE</span>
        <button className="text-button" onClick={() => setOpen(allOpen ? [] : game.players.map((player) => player.id))}>{allOpen ? 'Collapse all' : 'Expand all'}</button>
      </div>
      <ul className="final-player-list">
        {game.players.map((player) => {
          const isWinner = player.id === game.winnerId;
          const expanded = open.includes(player.id);
          const totals = winValue(player);
          return (
            <li className={`final-player ${isWinner ? 'final-player-winner' : ''}`} key={player.id}>
              <button className="final-player-head" onClick={() => toggle(player.id)} aria-expanded={expanded}>
                <b style={{ background: PROPERTIES[player.properties[0]?.color ?? 'brown']?.color ?? '#888' }} />
                <strong>{player.name}</strong>
                {isWinner && <Crown size={13} />}
                <span>{completeSets(player)} sets · ${totals.total}M</span>
                {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
              {expanded && <div className="final-player-body">
                {groupsOf(player).map((group) => <div className="final-group" key={group.label}>
                  <span className="final-group-label">{group.label}</span>
                  <div className="final-cards">{group.cards.map((card) => <CardView card={card} small key={card.id} />)}{group.improvements?.length ? <span className="final-improvements">{group.improvements.map((card) => <CardView card={card} small key={card.id} />)}</span> : null}</div>
                </div>)}
                {!player.bank.length && !player.properties.length && !player.hand.length && <p className="final-empty">Nothing on the table.</p>}
              </div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
