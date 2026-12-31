import { useEffect, useRef, useState } from 'react';
import type { Card, GameState } from '../game/types';
import { CardView } from './CardView';

type Transfer = NonNullable<GameState['lastTransfers']>[number];
type Flight = { key: string; card: Card; from: DOMRect; to: DOMRect; delay: number };

const CARD_W = 64;
const CARD_H = 90;

function playerRect(playerId: string): DOMRect | null {
  const element = document.querySelector(`[data-player-id="${playerId}"]`);
  return element ? element.getBoundingClientRect() : null;
}

function findCard(game: GameState, cardId: string): Card | undefined {
  for (const player of game.players) {
    const inBank = player.bank.find((card) => card.id === cardId);
    if (inBank) return inBank;
    for (const set of player.properties) {
      const inSet = set.cards.find((card) => card.id === cardId);
      if (inSet) return inSet;
      if (set.house?.id === cardId) return set.house;
      if (set.hotel?.id === cardId) return set.hotel;
    }
    const inHand = player.hand.find((card) => card.id === cardId);
    if (inHand) return inHand;
  }
  return undefined;
}

function centerOf(rect: DOMRect) {
  return { left: rect.left + rect.width / 2 - CARD_W / 2, top: rect.top + rect.height / 2 - CARD_H / 2 };
}

function FlightCard({ flight }: { flight: Flight }) {
  const start = centerOf(flight.from);
  const end = centerOf(flight.to);
  const style = {
    left: start.left,
    top: start.top,
    animationDelay: `${flight.delay}ms`,
    '--dx': `${end.left - start.left}px`,
    '--dy': `${end.top - start.top}px`,
  } as React.CSSProperties;
  return (
    <div className="card-flight" style={style}>
      <CardView card={flight.card} small />
    </div>
  );
}

/**
 * Draws a card flying from the player who lost it to the player who gained it.
 * The engine records every hand-over in `lastTransfers` and bumps `transferSeq`,
 * so each move animates exactly once no matter how often the state is cloned.
 */
export function CardTransfer({ game }: { game: GameState }) {
  const seen = useRef(0);
  const [flights, setFlights] = useState<Flight[]>([]);

  useEffect(() => {
    const seq = game.transferSeq ?? 0;
    const transfers = game.lastTransfers;
    if (!seq || seq === seen.current || !transfers?.length) return;
    seen.current = seq;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const next: Flight[] = [];
    transfers.forEach((transfer: Transfer) => {
      const from = playerRect(transfer.fromId);
      const to = playerRect(transfer.toId);
      if (!from || !to) return;
      const destination = document.querySelector(`[data-player-id="${transfer.toId}"]`);
      destination?.classList.add('transfer-target');
      window.setTimeout(() => destination?.classList.remove('transfer-target'), 950);
      transfer.cardIds.forEach((cardId, index) => {
        const card = findCard(game, cardId);
        if (!card) return;
        next.push({ key: `${seq}-${cardId}`, card, from, to, delay: index * 70 });
      });
    });

    if (!next.length) return;
    setFlights(next);
    const timer = window.setTimeout(() => setFlights([]), 1500);
    return () => window.clearTimeout(timer);
  }, [game.transferSeq, game.lastTransfers, game]);

  if (!flights.length) return null;
  return (
    <div className="card-flight-layer" aria-hidden="true">
      {flights.map((flight) => <FlightCard key={flight.key} flight={flight} />)}
    </div>
  );
}
