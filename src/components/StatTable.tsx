import { matchStats, standings, type GameState } from '../lib/engine';
import type { Player } from '../lib/types';
import { TIPS } from '../lib/help';
import { Flight, fmt1, signed } from './bits';
import { Tip } from './Tip';

interface Props {
  state: GameState;
  players: Player[];
  /** Rating change per player id, if known. */
  deltas?: Record<string, number>;
}

/** Per-player numbers for one match, best finisher first. */
export function StatTable({ state, players, deltas }: Props) {
  const stats = matchStats(state);
  const { mode, legsToWin } = state.config;
  const showLegs = legsToWin > 1;

  return (
    <div className="table-scroll">
      <table className="stats">
        <thead>
          <tr>
            <th scope="col">Player</th>
            {showLegs && (
              <th scope="col">
                <Tip text={TIPS.legsWon}>Legs</Tip>
              </th>
            )}
            {mode === 'x01' && (
              <>
                <th scope="col">
                  <Tip text={TIPS.average}>Average</Tip>
                </th>
                <th scope="col">
                  <Tip text={TIPS.bestTurn}>Best turn</Tip>
                </th>
                <th scope="col">
                  <Tip text={TIPS.tons}>100+</Tip>
                </th>
                <th scope="col">
                  <Tip text={TIPS.checkout}>Checkout</Tip>
                </th>
              </>
            )}
            {mode === 'cricket' && (
              <>
                <th scope="col">
                  <Tip text={TIPS.cricketPoints}>Points</Tip>
                </th>
                <th scope="col">
                  <Tip text={TIPS.mpr}>Marks a round</Tip>
                </th>
              </>
            )}
            {mode === 'clock' && (
              <th scope="col">
                <Tip text={TIPS.onTarget}>On target</Tip>
              </th>
            )}
            <th scope="col">
              <Tip text={TIPS.darts}>Darts</Tip>
            </th>
            {deltas && (
              <th scope="col">
                <Tip text={TIPS.ratingChange}>Rating</Tip>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {standings(state).map((i) => {
            const p = players[i];
            const st = stats[i];
            const delta = deltas?.[p.id];
            return (
              <tr key={p.id} className={i === state.winner ? 'is-winner' : ''}>
                <th scope="row">
                  <Flight color={p.color} />
                  {p.name}
                </th>
                {showLegs && <td>{state.players[i].legs}</td>}
                {mode === 'x01' && (
                  <>
                    <td>{fmt1(st.avg)}</td>
                    <td>{st.best}</td>
                    <td>{st.t100}</td>
                    <td>{st.checkout || 'None'}</td>
                  </>
                )}
                {mode === 'cricket' && (
                  <>
                    <td>{state.players[i].score}</td>
                    <td>{fmt1(st.mpr)}</td>
                  </>
                )}
                {mode === 'clock' && <td>{Math.round(st.hitRate * 100)}%</td>}
                <td>{st.darts}</td>
                {deltas && <td className={delta !== undefined && delta >= 0 ? 'up' : 'down'}>{delta === undefined ? '' : signed(delta)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
