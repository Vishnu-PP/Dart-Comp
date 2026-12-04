import { useMemo } from 'react';
import { Confetti } from '../components/Confetti';
import { StatTable } from '../components/StatTable';
import { Tip } from '../components/Tip';
import { BADGES, matchStats, modeLabel, roundsInLeg, standings, type GameState } from '../lib/engine';
import { career } from '../lib/stats';
import { actions } from '../lib/store';
import type { Data, Player } from '../lib/types';

interface Props {
  data: Data;
  state: GameState;
  players: Player[];
  onDone: () => void;
}

export function Summary({ data, state, players, onDone }: Props) {
  const live = data.live!;
  const { config } = state;
  const order = standings(state);
  const winner = players[state.winner!];
  const loser = players[order[order.length - 1]];
  const stats = matchStats(state);
  const rounds = roundsInLeg(state);
  const endLine = state.stopped
    ? ` ended early after ${rounds} ${rounds === 1 ? 'round' : 'rounds'}${config.legsToWin > 1 ? ` of leg ${state.leg + 1}` : ''}, ${winner.name} ahead.`
    : ` finished in ${stats[state.winner!].darts} darts.`;

  const deltas = useMemo(
    () => career([...data.matches, { ...live, finishedAt: Date.now() }]).deltas.get(live.id),
    [data.matches, live],
  );

  const legLine =
    config.legsToWin > 1
      ? ` ${order.map((i) => state.players[i].legs).join(' to ')} in legs,`
      : '';
  const earned = players
    .map((p, i) => ({ p, ids: [...new Set(stats[i].badges)] }))
    .filter((e) => e.ids.length > 0);

  function rematch() {
    actions.saveLive();
    const [first, ...rest] = config.playerIds;
    actions.startMatch({ ...config, playerIds: [...rest, first] });
  }

  function done() {
    actions.saveLive();
    onDone();
  }

  return (
    <div className="summary">
      <Confetti />
      <h1 className="display">{winner.name} wins</h1>
      <p className="summary-line">
        {modeLabel(config)},{legLine}{endLine}
      </p>
      {config.stake && (
        <p className="stake">
          <strong>{loser.name} owes:</strong> {config.stake}
        </p>
      )}

      <StatTable state={state} players={players} deltas={deltas} />

      {earned.length > 0 && (
        <ul className="earned">
          {earned.map(({ p, ids }) => (
            <li key={p.id}>
              <strong>{p.name}</strong> earned{' '}
              {ids.map((b, k) => (
                <span key={b}>
                  {k > 0 && ', '}
                  <Tip text={BADGES[b].how + '.'}>{BADGES[b].name}</Tip>
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}

      <div className="summary-actions">
        <button type="button" className="btn btn-primary btn-big" onClick={rematch}>
          Play again
        </button>
        <button type="button" className="btn btn-quiet btn-big" onClick={done}>
          Save and close
        </button>
        <button type="button" className="link" onClick={() => actions.undo()}>
          {state.stopped ? 'Carry on playing' : 'Undo the last dart'}
        </button>
      </div>
      <p className="muted">Play again keeps the same game and moves {players[0].name} to the back of the throw order.</p>
    </div>
  );
}
