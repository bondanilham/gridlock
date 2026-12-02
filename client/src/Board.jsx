import { useMemo, useRef, useState } from 'react';
import { legalMoves, wallError } from '../../shared/rules.js';

// Board geometry in SVG units: cells of size S with wall gaps of size G.
const S = 56;
const G = 14;
const P = S + G;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sameWall = (a, b) => a === b || (a && b && a.r === b.r && a.c === b.c && a.o === b.o);

function wallRect({ r, c, o }) {
  return o === 'h'
    ? { x: c * P, y: r * P + S, width: 2 * S + G, height: G }
    : { x: c * P + S, y: r * P, width: G, height: 2 * S + G };
}

export default function Board({ game, me, canAct, onAction }) {
  const N = game.size;
  const W = N * S + (N - 1) * G;
  const flip = me === 'blue'; // each player sees their own pawn at the bottom
  const svgRef = useRef(null);
  const [hoverWall, setHoverWall] = useState(null);

  const moves = useMemo(() => (canAct ? legalMoves(game, me) : []), [game, me, canAct]);
  const canWall = canAct && game.wallsLeft[me] > 0;
  const preview = canWall && hoverWall ? { ...hoverWall, error: wallError(game, me, hoverWall) } : null;

  function boardPoint(e) {
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * W;
    return flip ? { x: W - x, y: W - y } : { x, y };
  }

  // In a gap between cells → the wall centred on the nearest intersection,
  // horizontal or vertical depending on which way the gap runs.
  function wallNear({ x, y }) {
    if (x % P <= S && y % P <= S) return null; // inside a cell
    const r = clamp(Math.round((y - S - G / 2) / P), 0, N - 2);
    const c = clamp(Math.round((x - S - G / 2) / P), 0, N - 2);
    const dx = Math.abs(x - (c * P + S + G / 2));
    const dy = Math.abs(y - (r * P + S + G / 2));
    return { r, c, o: dx >= dy ? 'h' : 'v' };
  }

  function onPointerMove(e) {
    if (e.pointerType !== 'mouse' || !canWall) return;
    const wall = wallNear(boardPoint(e));
    setHoverWall((prev) => (sameWall(prev, wall) ? prev : wall));
  }

  function onPointerUp(e) {
    if (!canAct) return;
    const point = boardPoint(e);
    const wall = canWall ? wallNear(point) : null;

    if (wall) {
      // Touch has no hover: the first tap previews, a second tap confirms.
      if (e.pointerType !== 'mouse' && !sameWall(hoverWall, wall)) return setHoverWall(wall);
      if (!wallError(game, me, wall)) {
        setHoverWall(null);
        onAction({ type: 'wall', ...wall });
      }
      return;
    }

    setHoverWall(null);
    const r = Math.floor(point.y / P);
    const c = Math.floor(point.x / P);
    if (moves.some((m) => m.r === r && m.c === c)) onAction({ type: 'move', r, c });
  }

  let hint = '';
  if (canAct) {
    if (preview) hint = preview.error ?? 'Click (or tap again) to place the wall';
    else if (canWall) hint = 'Move to a highlighted square, or place a wall in a gap between squares.';
    else hint = 'No walls left. Move to a highlighted square.';
  }

  const cells = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const goal = r === 0 ? 'goal-red' : r === N - 1 ? 'goal-blue' : '';
      const movable = moves.some((m) => m.r === r && m.c === c) ? 'movable' : '';
      cells.push(
        <rect key={`${r},${c}`} className={`cell ${goal} ${movable}`} x={c * P} y={r * P} width={S} height={S} rx={8} />,
      );
    }
  }

  return (
    <div className="board-wrap">
      <svg
        ref={svgRef}
        className={`board ${canAct ? 'active' : ''}`}
        viewBox={`0 0 ${W} ${W}`}
        onPointerMove={onPointerMove}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHoverWall(null)}
        onPointerUp={onPointerUp}
        role="img"
        aria-label="Game board"
      >
        <g transform={flip ? `rotate(180 ${W / 2} ${W / 2})` : undefined}>
          {cells}
          {moves.map(({ r, c }) => (
            <circle key={`m${r},${c}`} className={`move-dot ${me}`} cx={c * P + S / 2} cy={r * P + S / 2} r={7} />
          ))}
          {game.walls.map((w) => (
            <rect key={`${w.o}${w.r},${w.c}`} className={`wall ${w.by}`} {...wallRect(w)} rx={4} />
          ))}
          {preview && (
            <rect className={`wall preview ${preview.error ? 'bad' : me}`} {...wallRect(preview)} rx={4} />
          )}
          {['red', 'blue'].map((color) => {
            const { r, c } = game.pawns[color];
            const toMove = game.turn === color && !game.winner;
            return (
              <g key={color} className="pawn-pos" style={{ transform: `translate(${c * P + S / 2}px, ${r * P + S / 2}px)` }}>
                <circle className={`pawn ${color} ${toMove ? 'to-move' : ''}`} r={S * 0.34} />
              </g>
            );
          })}
        </g>
      </svg>
      <p className="hint">{hint}</p>
    </div>
  );
}
