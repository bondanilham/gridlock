import { useEffect, useRef, useState } from 'react';
import { socket, getPlayerId, request } from './socket.js';
import Board from './Board.jsx';
import { WALLS_PER_PLAYER, opponent } from '../../shared/rules.js';

const roomFromUrl = () => new URLSearchParams(window.location.search).get('room');

function setUrlRoom(code) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  window.history.replaceState(null, '', url);
}

export default function App() {
  const [session, setSession] = useState(null); // { code, color }
  const [room, setRoom] = useState(null); // latest room:state from the server
  const [connected, setConnected] = useState(socket.connected);
  const [error, setError] = useState('');
  const sessionRef = useRef(null);
  const errorTimer = useRef(null);

  function flash(message) {
    setError(message);
    clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => setError(''), 3500);
  }

  function handleSeat(res) {
    if (res.error) {
      sessionRef.current = null;
      setSession(null);
      setUrlRoom(null);
      flash(res.error);
      return;
    }
    sessionRef.current = res;
    setSession(res);
    setUrlRoom(res.code);
  }

  const join = async (code) => handleSeat(await request('room:join', { code, playerId: getPlayerId() }));
  const create = async (visibility) =>
    handleSeat(await request('room:create', { playerId: getPlayerId(), visibility }));

  useEffect(() => {
    // (Re)join on every connect, so a refresh or dropped connection keeps the seat.
    const onConnect = () => {
      setConnected(true);
      const code = sessionRef.current?.code ?? roomFromUrl();
      if (code) join(code);
    };
    const onDisconnect = () => setConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', setRoom);
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', setRoom);
    };
  }, []);

  async function act(action) {
    const res = await request('game:action', action);
    if (res.error) flash(res.error);
  }

  function leave() {
    socket.emit('room:leave');
    sessionRef.current = null;
    setSession(null);
    setRoom(null);
    setUrlRoom(null);
  }

  if (!session || room?.code !== session.code) {
    return <Lobby onCreate={create} onJoin={join} error={error} connected={connected} />;
  }

  return (
    <Game
      room={room}
      me={session.color}
      connected={connected}
      error={error}
      onAction={act}
      onRematch={() => socket.emit('game:rematch')}
      onLeave={leave}
    />
  );
}

const VISIBILITY = {
  public: 'Listed on the homepage. Anyone can join.',
  private: 'Only people with the code or invite link can join.',
};

function Lobby({ onCreate, onJoin, error, connected }) {
  const [code, setCode] = useState('');
  const [visibility, setVisibility] = useState('public');
  const openRooms = usePublicRooms(connected);

  return (
    <main className="lobby">
      <h1 className="logo">Gridlock</h1>
      <p className="tagline">Race your pawn to the far side. Wall off your rival.</p>

      <section className="card">
        <div className="segmented" role="radiogroup" aria-label="Room visibility">
          {Object.keys(VISIBILITY).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={visibility === v}
              className={visibility === v ? 'selected' : ''}
              onClick={() => setVisibility(v)}
            >
              {v === 'public' ? 'Public' : 'Private'}
            </button>
          ))}
        </div>
        <p className="muted small">{VISIBILITY[visibility]}</p>
        <button className="primary" onClick={() => onCreate(visibility)} disabled={!connected}>
          Create a {visibility} game
        </button>
        {!connected && <p className="muted">Connecting to server…</p>}
        {error && <p className="error">{error}</p>}
      </section>

      <section className="card">
        <h2 className="card-title">Open games</h2>
        {openRooms.length === 0 ? (
          <p className="muted small empty">No open games right now. Create one and wait for a challenger.</p>
        ) : (
          <ul className="room-list">
            {openRooms.map((r) => (
              <li key={r.code}>
                <code>{r.code}</code>
                <span className="muted small">
                  <TimeAgo time={r.createdAt} />
                </span>
                <button onClick={() => onJoin(r.code)} disabled={!connected}>
                  Join
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="divider">or enter a code</div>
        <form
          className="join"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) onJoin(code.trim().toUpperCase());
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Room code"
            maxLength={5}
            aria-label="Room code"
            autoComplete="off"
            spellCheck="false"
          />
          <button type="submit" disabled={!connected || !code.trim()}>
            Join
          </button>
        </form>
      </section>

      <details className="rules">
        <summary>How to play</summary>
        <ul>
          <li>Red starts at the bottom, blue at the top. Reach the opposite edge to win.</li>
          <li>On your turn, either move one square or place a wall.</li>
          <li>Walls are two squares long and block movement. Each player has {WALLS_PER_PLAYER}.</li>
          <li>A wall can never completely cut a player off from their goal.</li>
          <li>If the pawns are face to face, you can jump over. If a wall is behind, step diagonally.</li>
        </ul>
      </details>
    </main>
  );
}

/** Live list of public rooms waiting for an opponent, while the lobby is shown. */
function usePublicRooms(connected) {
  const [rooms, setRooms] = useState([]);
  useEffect(() => {
    if (!connected) return;
    socket.on('lobby:list', setRooms);
    request('lobby:subscribe', null).then(setRooms);
    return () => {
      socket.off('lobby:list', setRooms);
      socket.emit('lobby:unsubscribe');
    };
  }, [connected]);
  return rooms;
}

function TimeAgo({ time }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

function Game({ room, me, connected, error, onAction, onRematch, onLeave }) {
  const { game, seats, code } = room;
  const them = opponent(me);
  const waiting = !seats[them];
  const theyLeft = seats[them] && !seats[them].connected;
  const myTurn = !waiting && !game.winner && game.turn === me;
  const [copied, setCopied] = useState(false);

  let status;
  if (!connected) status = 'Reconnecting…';
  else if (waiting) status = 'Waiting for an opponent to join…';
  else if (game.winner) status = game.winner === me ? 'You win!' : 'You lose.';
  else if (theyLeft) status = 'Opponent disconnected. Waiting for them to come back…';
  else status = myTurn ? 'Your turn' : 'Opponent’s turn';

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt('Copy this invite link:', window.location.href);
    }
  }

  return (
    <main className="game">
      <header className="topbar">
        <h1 className="logo small">Gridlock</h1>
        <div className="room">
          <span className={`badge ${room.visibility}`}>{room.visibility === 'public' ? 'Public' : 'Private'}</span>
          <span className="muted">Room</span> <code>{code}</code>
          <button className="ghost" onClick={copyLink}>
            {copied ? 'Copied!' : 'Copy invite link'}
          </button>
        </div>
      </header>

      <PlayerBar color={them} label={waiting ? 'Waiting…' : 'Opponent'} game={game} offline={theyLeft} />
      <Board game={game} me={me} canAct={myTurn && connected} onAction={onAction} />
      <PlayerBar color={me} label="You" game={game} />

      <p className={`status ${game.winner ? (game.winner === me ? 'win' : 'lose') : ''}`}>{status}</p>
      {error && <p className="error">{error}</p>}

      <div className="actions">
        {game.winner && (
          <button className="primary" onClick={onRematch} disabled={room.rematch.includes(me)}>
            {room.rematch.includes(me)
              ? 'Waiting for opponent…'
              : room.rematch.includes(them)
                ? 'Opponent wants a rematch. Accept'
                : 'Rematch'}
          </button>
        )}
        <button className="ghost" onClick={onLeave}>
          Leave game
        </button>
      </div>
    </main>
  );
}

function PlayerBar({ color, label, game, offline }) {
  const active = game.turn === color && !game.winner;
  return (
    <div className={`player ${color} ${active ? 'active' : ''}`}>
      <span className={`dot ${color}`} />
      <span className="name">
        {label}
        {offline && <span className="muted"> (offline)</span>}
      </span>
      <span className="walls" title={`${game.wallsLeft[color]} walls left`}>
        {Array.from({ length: WALLS_PER_PLAYER }, (_, i) => (
          <span key={i} className={i < game.wallsLeft[color] ? 'on' : ''} />
        ))}
      </span>
    </div>
  );
}
