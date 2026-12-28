import {
  allowAction, bankCard, discardForLimit, drawTurnCards, endTurn, GameError, interactionRespondent,
  payInteraction, playDebtOrBirthday, playImprovement, playJustSayNo, playPassGo, playProperty,
  playSteal, reassignWildcard, sendRent, startRent, toggleRentDouble, cancelRent,
} from './engine';
import type { GameState, PropertyColor } from './types';

export type GameCommand =
  | { type: 'draw_turn' }
  | { type: 'bank'; cardId: string }
  | { type: 'property'; cardId: string; color?: PropertyColor }
  | { type: 'pass_go'; cardId: string }
  | { type: 'improvement'; cardId: string; color: PropertyColor }
  | { type: 'start_rent'; cardId: string; color: PropertyColor; targetId?: string }
  | { type: 'toggle_double' }
  | { type: 'cancel_rent' }
  | { type: 'send_rent' }
  | { type: 'debt'; cardId: string; targetId: string }
  | { type: 'birthday'; cardId: string }
  | { type: 'steal'; cardId: string; targetId: string; color: PropertyColor; cardIds: string[]; exchangeCardId?: string }
  | { type: 'just_say_no' }
  | { type: 'allow' }
  | { type: 'pay'; cardIds: string[] }
  | { type: 'end_turn' }
  | { type: 'discard'; cardId: string }
  | { type: 'reassign_wildcard'; cardId: string; color: PropertyColor };

function actorForCommand(state: GameState, command: GameCommand): string {
  if (command.type === 'just_say_no' || command.type === 'allow') {
    const respondent = interactionRespondent(state);
    if (!respondent) throw new GameError('There is no action to respond to.');
    return respondent;
  }
  if (command.type === 'pay') {
    if (state.interaction?.type !== 'payment') throw new GameError('There is no payment to make.');
    return state.interaction.debtorId;
  }
  return state.players[state.currentPlayer].id;
}

export function executeCommand(state: GameState, command: GameCommand, playerId: string): GameState {
  if (state.phase === 'gameover') throw new GameError('The game is already complete.');
  if (actorForCommand(state, command) !== playerId) throw new GameError('It is not your turn to make that move.');
  switch (command.type) {
    case 'draw_turn': return drawTurnCards(state);
    case 'bank': return bankCard(state, command.cardId);
    case 'property': return playProperty(state, command.cardId, command.color);
    case 'pass_go': return playPassGo(state, command.cardId);
    case 'improvement': return playImprovement(state, command.cardId, command.color);
    case 'start_rent': return startRent(state, command.cardId, command.color, command.targetId);
    case 'toggle_double': return toggleRentDouble(state);
    case 'cancel_rent': return cancelRent(state);
    case 'send_rent': return sendRent(state);
    case 'debt': return playDebtOrBirthday(state, command.cardId, command.targetId);
    case 'birthday': return playDebtOrBirthday(state, command.cardId);
    case 'steal': return playSteal(state, command.cardId, command.targetId, command.color, command.cardIds, command.exchangeCardId);
    case 'just_say_no': return playJustSayNo(state, playerId);
    case 'allow': return allowAction(state);
    case 'pay': return payInteraction(state, command.cardIds);
    case 'end_turn': return endTurn(state);
    case 'discard': return discardForLimit(state, command.cardId);
    case 'reassign_wildcard': return reassignWildcard(state, command.cardId, command.color);
    default: {
      const exhaustive: never = command;
      throw new GameError(`Unknown command: ${JSON.stringify(exhaustive)}`);
    }
  }
}

export function commandActor(state: GameState, command: GameCommand) {
  return actorForCommand(state, command);
}
