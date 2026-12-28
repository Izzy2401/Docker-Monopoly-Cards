import { Banknote, Building2, CalendarDays, CircleDollarSign, Copy, Crown, HandCoins, Hotel, Layers3, OctagonX, ReceiptText, Repeat2, Shield, Sparkles, Swords, Ticket, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { ACTION_INFO, PROPERTIES } from '../game/constants';
import type { ActionName, Card } from '../game/types';

const actionIcons: Record<ActionName, ReactNode> = {
  dealbreaker: <Swords size={30} />, sly: <Sparkles size={30} />, forced: <Repeat2 size={30} />,
  debt: <HandCoins size={30} />, birthday: <CalendarDays size={30} />, passgo: <Ticket size={30} />,
  double: <Copy size={30} />, house: <Building2 size={30} />, hotel: <Hotel size={30} />,
  justsayno: <OctagonX size={30} />,
};

export function CardView({ card, selected, small, onClick, disabled, className = '', style }: {
  card: Card;
  selected?: boolean;
  small?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const classes = `game-card ${card.kind} ${small ? 'card-small' : ''} ${selected ? 'card-selected' : ''} ${disabled ? 'card-disabled' : ''} ${className}`;
  const content = (
    <>
      {card.kind === 'property' && card.colors.map((color, index) => (
        <span className="property-band" key={color} style={{ background: PROPERTIES[color].color, '--band-index': index } as React.CSSProperties} />
      ))}
      {card.kind !== 'rent' && <div className="card-corner">{card.value > 0 ? `${card.value}M` : '—'}</div>}
      <div className="card-body">
        {card.kind === 'property' && (
          <>
            <div className="property-symbol" style={{ borderColor: PROPERTIES[card.colors[0]].dark }}>
              <Layers3 size={small ? 15 : 23} strokeWidth={1.5} />
            </div>
            <strong>{card.colors.length > 2 ? 'WILD' : card.colors.length === 2 ? card.colors.map((c) => PROPERTIES[c].short).join(' / ') : PROPERTIES[card.colors[0]].short}</strong>
            <span className="card-caption">{card.colors.length > 1 ? 'Property wild' : 'Property'}</span>
            {!small && <div className="rent-ladder">{PROPERTIES[card.colors[0]].rent.map((rent) => <span key={rent}>${rent}</span>)}</div>}
          </>
        )}
        {card.kind === 'money' && (
          <><CircleDollarSign size={small ? 17 : 24} strokeWidth={1.4} /><strong className="money-value">${card.value}</strong><span className="card-caption">Bank card</span></>
        )}
        {card.kind === 'rent' && (
          <><ReceiptText size={small ? 17 : 24} strokeWidth={1.5} /><strong className="rent-title">RENT</strong><span className="card-caption">{card.colors.length === 10 ? 'Any property' : card.colors.map((c) => PROPERTIES[c].short).join(' / ')}</span>{!small && <div className="rent-dots">{card.colors.map((c) => <i key={c} style={{ background: PROPERTIES[c].color }} />)}</div>}</>
        )}
        {card.kind === 'action' && (
          <><span className="action-icon">{card.action ? actionIcons[card.action] : <Sparkles size={25} />}</span><strong>{ACTION_INFO[card.action!].name}</strong><span className="card-caption">Action · bankable</span></>
        )}
      </div>
      {!small && <div className="card-footer">{card.kind === 'property' ? 'BUILD YOUR EMPIRE' : card.kind === 'money' ? 'DEAL HOUSE' : card.kind === 'rent' ? 'TIME TO COLLECT' : ACTION_INFO[card.action!].short + ' ACTION'}</div>}
    </>
  );
  if (onClick) {
    return <button type="button" className={classes} onClick={onClick} disabled={disabled} style={style} aria-pressed={selected} aria-label={`${card.name}, $${card.value} million`}>{content}</button>;
  }
  return <div className={classes} style={style} aria-label={`${card.name}, $${card.value} million`}>{content}</div>;
}

export function PropertyGroup({ color, cards, house, hotel, compact = false, onCardClick }: { color: keyof typeof PROPERTIES; cards: Card[]; house?: Card; hotel?: Card; compact?: boolean; onCardClick?: (card: Card) => void }) {
  const info = PROPERTIES[color];
  const full = cards.length >= info.size;
  return (
    <div className={`property-group ${compact ? 'property-group-compact' : ''} ${full ? 'set-complete' : ''}`}>
      <div className="property-group-title"><i style={{ background: info.color }} /><span>{info.name}</span><b>{cards.length}/{info.size}</b></div>
      <div className="property-mini-fan">
        {cards.map((card, index) => {
          const mini = <>{card.colors.length > 1 ? 'W' : info.short}<span>{card.value > 0 ? `$${card.value}` : '—'}</span></>;
          const style = { '--i': index, '--property': info.color } as React.CSSProperties;
          return onCardClick && card.colors.length > 1
            ? <button className="property-mini property-mini-wild" key={card.id} style={style} onClick={() => onCardClick(card)} aria-label={`Move ${card.name}`}>{mini}</button>
            : <div className="property-mini" key={card.id} style={style}>{mini}</div>;
        })}
        {house && <span className="improvement"><Building2 size={10} /> H</span>}
        {hotel && <span className="improvement"><Hotel size={10} /> HT</span>}
      </div>
      {!compact && <div className="rent-progress">{info.rent.map((_, index) => <i key={index} className={index < cards.length ? 'filled' : ''} />)}</div>}
    </div>
  );
}

export function CardBack({ count, deck = false }: { count?: number; deck?: boolean }) {
  return (
    <div className={`card-back ${deck ? 'deck-back' : ''}`}>
      <div className="card-back-pattern" />
      <div className="card-back-logo"><Crown size={deck ? 25 : 15} /><span>DH</span></div>
      {count !== undefined && <span className="card-back-count">{count}</span>}
    </div>
  );
}

export function BankDisplay({ cards, total }: { cards: Card[]; total: number }) {
  return (
    <div className="bank-display"><Banknote size={14} /><span>Bank</span><strong>${total}M</strong>
      <div className="bank-card-values">{cards.slice(-4).map((card) => <span key={card.id}>${card.value}</span>)}</div>
    </div>
  );
}

export function EmptyProperties({ children = 'No properties on the table yet' }: { children?: React.ReactNode }) {
  return <div className="empty-properties"><Shield size={17} /><span>{children}</span></div>;
}

export function Avatar({ name, index, active }: { name: string; index: number; active: boolean }) {
  return <span className={`avatar avatar-${index} ${active ? 'avatar-active' : ''}`}>{name.trim().charAt(0).toUpperCase() || <UsersRound size={17} />}</span>;
}
