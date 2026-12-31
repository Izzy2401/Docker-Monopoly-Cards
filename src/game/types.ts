export type PropertyColor = 'brown' | 'lightblue' | 'pink' | 'orange' | 'red' | 'yellow' | 'green' | 'darkblue' | 'railroad' | 'utility';

export type CardKind = 'property' | 'money' | 'rent' | 'action';
export type ActionName = 'dealbreaker' | 'sly' | 'forced' | 'debt' | 'birthday' | 'passgo' | 'double' | 'house' | 'hotel' | 'justsayno';

export interface Card {
  id: string;
  kind: CardKind;
  name: string;
  value: number;
  colors: PropertyColor[];
  action?: ActionName;
  assignedColor?: PropertyColor;
}

export interface PropertySet {
  color: PropertyColor;
  cards: Card[];
  house?: Card;
  hotel?: Card;
}

export interface Player {
  id: string;
  name: string;
  isBot: boolean;
  hand: Card[];
  bank: Card[];
  properties: PropertySet[];
}

export type Phase = 'draw' | 'action' | 'discard' | 'gameover';

export interface LogEntry {
  id: string;
  text: string;
  tone?: 'good' | 'bad' | 'neutral' | 'action';
}

export interface RentProposal {
  rentCardId: string;
  color: PropertyColor;
  targetId: string;
  doubleCardId?: string;
}

export type Interaction =
  | {
      type: 'payment';
      creditorId: string;
      debtorId: string;
      amount: number;
      source: 'rent' | 'debt' | 'birthday';
      color?: PropertyColor;
      noCount: number;
      description: string;
    }
  | {
      type: 'takeProperty';
      actorId: string;
      targetId: string;
      color: PropertyColor;
      cardIds: string[];
      mode: 'full' | 'sly' | 'forced';
      exchangeCardId?: string;
      noCount: number;
      description: string;
    };

export interface GameState {
  players: Player[];
  deck: Card[];
  discard: Card[];
  currentPlayer: number;
  firstPlayer: number;
  phase: Phase;
  playsUsed: number;
  turn: number;
  interaction?: Interaction;
  queuedInteractions?: Interaction[];
  rentProposal?: RentProposal;
  winnerId?: string;
  log: LogEntry[];
  lastEvent?: string;
  /** Set whenever cards change hands, so the table can animate the move. */
  lastTransfers?: Array<{ cardIds: string[]; fromId: string; toId: string; kind: 'steal' | 'swap' | 'pay' }>;
  /** Bumped on every transfer so the UI animates each move exactly once. */
  transferSeq?: number;
}

export interface PlayerSetup {
  id?: string;
  name: string;
  isBot: boolean;
}
