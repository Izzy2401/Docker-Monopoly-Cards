import { Banknote, Building2, CalendarDays, Castle, CircleDollarSign, Copy, Crown, HandCoins, Home, Hotel, Landmark, OctagonX, ReceiptText, Repeat2, Shield, Sparkles, Store, Sun, Swords, Ticket, TrainFront, TreePine, UsersRound, Waves, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { ACTION_INFO, PROPERTIES } from '../game/constants';
import type { ActionName, Card, PropertyColor } from '../game/types';

const actionIcons: Record<ActionName, ReactNode> = {
  dealbreaker: <Swords size={30} />, sly: <Sparkles size={30} />, forced: <Repeat2 size={30} />,
  debt: <HandCoins size={30} />, birthday: <CalendarDays size={30} />, passgo: <Ticket size={30} />,
  double: <Copy size={30} />, house: <Home size={30} />, hotel: <Hotel size={30} />,
  justsayno: <OctagonX size={30} />,
};

const propertyIconComponents: Record<PropertyColor, typeof Home> = {
  brown: Home,
  lightblue: Waves,
  pink: Store,
  orange: Sun,
  red: Building2,
  yellow: Castle,
  green: TreePine,
  darkblue: Landmark,
  railroad: TrainFront,
  utility: Zap,
};

function PropertyIcon({ color, size }: { color: PropertyColor; size: number }) {
  const Icon = propertyIconComponents[color];
  return <Icon size={size} strokeWidth={1.5} />;
}

function propertyTitle(card: Card, small: boolean) {
  if (card.colors.length > 2) return small ? 'Wildcard' : 'Any color';
  if (card.colors.length === 2) return small ? 'Wildcard' : card.colors.map((color) => PROPERTIES[color].name).join(' / ');
  return PROPERTIES[card.colors[0]].name;
}

function propertyCaption(card: Card) {
  if (card.colors.length === 10) return 'Wild property · any set';
  if (card.colors.length === 2) return 'Two-color wild · choose a set';
  const info = PROPERTIES[card.colors[0]];
  return `${info.size}-card set · $${info.value}M`;
}

export function CardView({ card, selected, small, onClick, disabled, className = '', style }: {
  card: Card;
  selected?: boolean;
  small?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const isWild = card.kind === 'property' && card.colors.length > 1;
  const propertyInfo = PROPERTIES[card.colors[0] ?? 'brown'];
  const classes = `game-card ${card.kind} ${small ? 'card-small' : ''} ${isWild ? 'property-wild' : ''} ${selected ? 'card-selected' : ''} ${disabled ? 'card-disabled' : ''} ${className}`;
  const propertyStyle = card.kind === 'property' ? {
    '--property': propertyInfo.color,
    '--property-tint': `${propertyInfo.color}18`,
  } as React.CSSProperties : {};
  const content = (
    <>
      {card.kind === 'property' && card.colors.map((color, index) => (
        <span className="property-band" key={color} style={{ background: PROPERTIES[color].color, '--band-index': index } as React.CSSProperties} />
      ))}
      {/* Rent cards print a bank value too, so every card shows its $XM. */}
      <div className="card-corner">{card.value > 0 ? `${card.value}M` : '—'}</div>
      <div className="card-body">
        {card.kind === 'property' && (
          <>
            <div className={`property-symbol ${isWild ? 'property-symbol-wild' : ''}`} style={isWild ? undefined : { borderColor: propertyInfo.dark, color: propertyInfo.dark, background: `${propertyInfo.color}22` }}>
              {isWild ? <Sparkles size={small ? 17 : 26} strokeWidth={1.5} /> : <PropertyIcon color={card.colors[0]} size={small ? 17 : 26} />}
            </div>
            <strong className="property-name">{propertyTitle(card, Boolean(small))}</strong>
            <span className="card-caption">{propertyCaption(card)}</span>
            {!small && <div className="rent-ladder" aria-label={`Rent by set: ${propertyInfo.rent.join(', ')} million`}>
              <span className="rent-ladder-label">RENT</span>
              {propertyInfo.rent.map((rent, index) => <span className="rent-step" key={`${rent}-${index}`}><b>${rent}M</b><small>{index + 1}{index === propertyInfo.rent.length - 1 ? ' card' : ' cards'}</small></span>)}
            </div>}
          </>
        )}
        {card.kind === 'money' && (
          <><CircleDollarSign size={small ? 17 : 24} strokeWidth={1.4} /><strong className="money-value">${card.value}</strong><span className="card-caption">Bank card</span></>
        )}
        {card.kind === 'rent' && (
          <><ReceiptText size={small ? 17 : 24} strokeWidth={1.5} /><strong className="rent-title">RENT</strong><span className="card-caption rent-color-names">{card.colors.length === 10 ? 'Any property' : card.colors.map((c) => PROPERTIES[c].name).join(' / ')}</span>{!small && <div className="rent-dots">{card.colors.map((c) => <i key={c} style={{ background: PROPERTIES[c].color }} />)}</div>}</>
        )}
        {card.kind === 'action' && (
          <><span className="action-icon">{card.action ? actionIcons[card.action] : <Sparkles size={25} />}</span><strong>{ACTION_INFO[card.action!].name}</strong><span className="card-caption">Action · bankable</span></>
        )}
      </div>
      {!small && <div className="card-footer">{card.kind === 'property' ? 'BUILD YOUR EMPIRE' : card.kind === 'money' ? 'DEAL HOUSE' : card.kind === 'rent' ? 'TIME TO COLLECT' : 'ACTION CARD'}</div>}
    </>
  );
  const rootStyle = { ...propertyStyle, ...(style ?? {}) };
  if (onClick) {
    return <button type="button" className={classes} onClick={onClick} disabled={disabled} style={rootStyle} aria-pressed={selected} aria-label={`${card.name}, $${card.value} million`}>{content}</button>;
  }
  return <div className={classes} style={rootStyle} aria-label={`${card.name}, $${card.value} million`}>{content}</div>;
}

export function PropertyGroup({ color, cards, house, hotel, compact = false, onCardClick }: { color: keyof typeof PROPERTIES; cards: Card[]; house?: Card; hotel?: Card; compact?: boolean; onCardClick?: (card: Card) => void }) {
  const info = PROPERTIES[color];
  const full = cards.length >= info.size;
  // --property lets the completed-set glow take the set's own colour.
  const style = { '--property': info.color } as React.CSSProperties;
  return (
    <div className={`property-group ${compact ? 'property-group-compact' : ''} ${full ? 'set-complete' : ''}`} style={style}>
      <div className="property-group-title"><i style={{ background: info.color }} /><span>{info.name}</span><b>{cards.length}/{info.size}</b></div>
      <div className="property-mini-fan">
        <div className="property-mini-stack">
        {cards.map((card, index) => {
          const wild = card.colors.length > 1;
          const anyColor = card.colors.length > 2;
          const mini = <>
            <span className="property-mini-icon">{wild ? <Sparkles size={compact ? 11 : 14} /> : <PropertyIcon color={color} size={compact ? 11 : 14} />}</span>
            <span className="property-mini-name">{wild ? (anyColor ? 'ANY' : 'WILD') : info.name}</span>
            <span className="property-mini-value">{card.value > 0 ? `$${card.value}` : '—'}</span>
          </>;
          const style = { '--i': index, '--property': info.color } as React.CSSProperties;
          const classes = `property-mini${wild ? ` property-mini-wild${anyColor ? ' property-mini-any' : ''}` : ''}`;
          const hint = wild ? `${card.name} · wild as ${info.name}` : `${card.name} · ${info.name}`;
          return onCardClick && wild
            ? <button className={classes} key={card.id} style={style} onClick={() => onCardClick(card)} aria-label={`Move ${card.name}`} title={hint}>{mini}</button>
            : <div className={classes} key={card.id} style={style} title={hint}>{mini}</div>;
        })}
        </div>
        {(house || hotel) && <span className="improvement-stack">
          {house && <span className="improvement"><Home size={11} /> H</span>}
          {hotel && <span className="improvement"><Hotel size={11} /> HT</span>}
        </span>}
      </div>
      {!compact && <div className="rent-progress" aria-hidden="true">{info.rent.map((_, index) => <i key={index} className={index < cards.length ? 'filled' : ''} />)}</div>}
      <div className="rent-ladder rent-ladder-set" aria-label={`Rent by set: ${info.rent.map((rent, index) => `${index + 1} card${index === info.rent.length - 1 ? '' : 's'} pays $${rent} million`).join(', ')}`}>
        <span className="rent-ladder-label">RENT</span>
        {info.rent.map((rent, index) => <span className={`rent-step${index < cards.length ? ' rent-step-reached' : ''}`} key={`${rent}-${index}`}><b>${rent}M</b><small>{index + 1}{index === info.rent.length - 1 ? ' card' : ' cards'}</small></span>)}
      </div>
    </div>
  );
}

export function CardBack({ count, deck = false, style }: { count?: number; deck?: boolean; style?: React.CSSProperties }) {
  return (
    <div className={`card-back ${deck ? 'deck-back' : ''}`} style={style}>
      <div className="card-back-pattern" />
      <div className="card-back-logo"><Crown size={deck ? 25 : 15} /><span>DH</span></div>
      {count !== undefined && <span className="card-back-count">{count}</span>}
    </div>
  );
}

export function BankDisplay({ cards, total }: { cards: Card[]; total: number }) {
  return (
    <div className="bank-display"><Banknote size={14} /><span>Bank</span><strong>${total}M</strong>
      <div className="bank-card-values">{cards.slice(-4).map((card) => <span key={card.id} className={card.kind === 'action' ? 'bank-card-action' : ''} title={card.kind === 'action' ? `${card.name} · action card` : card.name}>${card.value}</span>)}</div>
    </div>
  );
}

export function EmptyProperties({ children = 'No properties on the table yet' }: { children?: React.ReactNode }) {
  return <div className="empty-properties"><Shield size={17} /><span>{children}</span></div>;
}

export function Avatar({ name, index, active }: { name: string; index: number; active: boolean }) {
  return <span className={`avatar avatar-${index} ${active ? 'avatar-active' : ''}`}>{name.trim().charAt(0).toUpperCase() || <UsersRound size={17} />}</span>;
}
