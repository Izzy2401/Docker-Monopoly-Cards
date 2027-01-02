import assert from 'node:assert/strict';
import WebSocket from 'ws';

const URL = process.env.SMOKE_URL ?? 'ws://127.0.0.1:3002/ws';
const API = URL.replace(/^ws/, 'http').replace(/\/ws$/, '');

class Client {
  constructor() {
    this.messages = [];
    this.socket = new WebSocket(URL);
    this.ready = new Promise((resolve, reject) => {
      this.socket.once('open', resolve);
      this.socket.once('error', reject);
    });
    this.socket.on('message', (data) => this.messages.push(JSON.parse(data.toString())));
  }

  send(message) { this.socket.send(JSON.stringify(message)); }

  async wait(test, label) {
    for (let attempt = 0; attempt < 250; attempt++) {
      const message = this.messages.find(test);
      if (message) return message;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`Timed out waiting for ${label}`);
  }

  close() { this.socket.close(); }
}

const clients = [];
try {
  const alice = new Client();
  const bob = new Client();
  const cara = new Client();
  clients.push(alice, bob, cara);
  await Promise.all(clients.map((client) => client.ready));

  alice.send({ type: 'create_room', hostName: 'Alice', roomName: 'Public test', isPrivate: false });
  const joinedAlice = await alice.wait((message) => message.type === 'joined', 'Alice creation');
  const code = joinedAlice.room.code;

  bob.send({ type: 'create_room', hostName: 'Bob', roomName: 'Private test', isPrivate: true });
  const joinedBobPrivate = await bob.wait((message) => message.type === 'joined', 'Bob private room');

  cara.send({ type: 'create_room', hostName: 'Cara', roomName: 'Second public', isPrivate: false });
  const joinedCara = await cara.wait((message) => message.type === 'joined', 'Cara creation');

  let response = await fetch(`${API}/api/lobbies`);
  let { lobbies } = await response.json();
  assert(lobbies.some((lobby) => lobby.code === code));
  assert(lobbies.some((lobby) => lobby.code === joinedCara.room.code));
  assert(!lobbies.some((lobby) => lobby.code === joinedBobPrivate.room.code));

  bob.send({ type: 'leave_room' });
  await bob.wait((message) => message.type === 'left', 'Bob leave');
  bob.send({ type: 'join_room', code, name: 'Bob' });
  const joinedBob = await bob.wait((message) => message.type === 'joined' && message.room.code === code, 'Bob join');

  alice.send({ type: 'set_privacy', isPrivate: true });
  await alice.wait((message) => message.type === 'snapshot' && message.room.isPrivate, 'private switch');
  response = await fetch(`${API}/api/lobbies`);
  ({ lobbies } = await response.json());
  assert(!lobbies.some((lobby) => lobby.code === code));

  alice.send({ type: 'set_privacy', isPrivate: false });
  await alice.wait((message) => message.type === 'snapshot' && !message.room.isPrivate, 'public switch');
  response = await fetch(`${API}/api/lobbies`);
  ({ lobbies } = await response.json());
  assert(lobbies.some((lobby) => lobby.code === code));

  // Computer players can be seated before the game starts, and removed again.
  alice.send({ type: 'add_bot' });
  const seated = await alice.wait((message) => message.type === 'snapshot' && message.room.players.some((player) => player.isBot), 'bot seated');
  const bot = seated.room.players.find((player) => player.isBot);
  assert(bot, 'the added seat should be a computer player');
  alice.send({ type: 'set_bot_speed', botSpeed: 'fast' });
  await alice.wait((message) => message.type === 'snapshot' && message.room.botSpeed === 'fast', 'bot speed');
  alice.send({ type: 'kick_player', playerId: bot.id });
  await alice.wait((message) => message.type === 'snapshot' && !message.room.players.some((player) => player.isBot), 'bot removed');

  alice.send({ type: 'start_game' });
  const aliceGame = await alice.wait((message) => message.type === 'snapshot' && message.room.game, 'Alice game');
  await bob.wait((message) => message.type === 'snapshot' && message.room.game, 'Bob game');
  const ownHand = aliceGame.room.game.players.find((player) => player.id === joinedAlice.playerId)?.hand;
  const otherHand = aliceGame.room.game.players.find((player) => player.id === joinedBob.playerId)?.hand;
  assert.equal(ownHand?.length, 5);
  assert(otherHand?.every((card) => card.name === 'Hidden card'));

  alice.send({ type: 'action', command: { type: 'draw_turn' } });
  await alice.wait((message) => message.type === 'snapshot' && message.room.game?.phase === 'action', 'draw');
  bob.send({ type: 'action', command: { type: 'end_turn' } });
  await bob.wait((message) => message.type === 'error' && /not your turn/.test(message.message), 'turn rejection');
  alice.send({ type: 'action', command: { type: 'end_turn' } });
  await alice.wait((message) => message.type === 'snapshot' && message.room.game?.currentPlayer === 1, 'turn advance');
  bob.send({ type: 'action', command: { type: 'draw_turn' } });
  await bob.wait((message) => message.type === 'snapshot' && message.room.game?.phase === 'action', 'Bob draw');
  alice.send({ type: 'chat', text: 'Hello table' });
  await alice.wait((message) => message.type === 'snapshot' && message.room.chat.some((entry) => entry.text === 'Hello table'), 'chat');

  console.log('PASS: concurrent rooms, visibility switching, bot seats, game start, private hands, turn authorization, drawing, chat');
} finally {
  for (const client of clients) client.close();
}
