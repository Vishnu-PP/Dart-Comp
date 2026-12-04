import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Flight, Legs, fmt1, matchPlayers } from '../components/bits';
import { Dartboard } from '../components/Dartboard';
import { Keypad } from '../components/Keypad';
import { RulesSheet } from '../components/RulesSheet';
import { Tip } from '../components/Tip';
import { checkout } from '../lib/checkout';
import {
  BADGES,
  CRICKET_NUMBERS,
  canStop,
  dartLabel,
  dartValue,
  matchStats,
  modeLabel,
  replay,
  roundsInLeg,
  turnBadges,
  type GameState,
  type Turn,
} from '../lib/engine';
import { TIPS, bustReason } from '../lib/help';
import { say, thud } from '../lib/sound';
import { actions } from '../lib/store';
import {
  clearPendingForManual,
  confirmPending,
  consumeIncoming,
  detectConfig,
  dismissPending,
  simulateDart,
  useDetection,
  type DetectState,
} from '../lib/detect';
import type { Dart, Data, Player } from '../lib/types';
import { Summary } from './Summary';

interface Call {
  big: string;
  small: string;
  tone: 'plain' | 'big' | 'bust' | 'win';
  id: number;
}

interface Props {
  data: Data;
  /** Leave the match screen. The match stays saved and can be resumed. */
  onLeave: () => void;
}

export function MatchScreen({ data, onLeave }: Props) {
  const live = data.live!;
  const state = useMemo(() => replay(live.config, live.darts, live.stopped), [live.config, live.darts, live.stopped]);
  const players = useMemo(() => matchPlayers(live, data), [live, data]);

  if (state.winner !== null) return <Summary data={data} state={state} players={players} onDone={onLeave} />;
  return <Play data={data} state={state} players={players} onLeave={onLeave} />;
}

/** What a player's headline number is in each game. */
function headline(state: GameState, i: number): string {
  const p = state.players[i];
  if (state.config.mode === 'clock') return p.target === 25 ? 'Bull' : String(p.target);
  return String(p.score);
}

function Play({ data, state, players, onLeave }: Props & { state: GameState; players: Player[] }) {
  const live = data.live!;
  const { config } = state;
  const { settings } = data;
  const stats = useMemo(() => matchStats(state), [state]);
  const [call, setCall] = useState<Call | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const stop = useMemo(() => canStop(state), [state]);

  useEffect(() => {
    if (!call) return;
    const t = window.setTimeout(() => setCall(null), call.tone === 'win' ? 2400 : call.tone === 'bust' ? 2800 : 1500);
    return () => window.clearTimeout(t);
  }, [call]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
      if (e.key === 'Backspace' || (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        actions.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function announce(t: Turn, next: GameState) {
    const who = players[t.player].name;
    const legDarts = next.turns.filter((x) => x.leg === t.leg && x.player === t.player).reduce((n, x) => n + x.darts.length, 0);
    const badge = turnBadges(t, config, legDarts)[0];
    const badgeName = badge ? BADGES[badge].name : '';
    let big: string;
    let small = badgeName || who;
    let tone: Call['tone'] = 'plain';
    let speech: string;

    if (next.winner !== null) {
      big = 'Game shot';
      small = `${who} wins the match`;
      tone = 'win';
      speech = `Game shot, and the match, ${who}`;
    } else if (t.won) {
      big = 'Game shot';
      small = `${who} takes leg ${t.leg + 1}`;
      tone = 'win';
      speech = `Game shot, and the leg, ${who}`;
    } else if (t.bust) {
      big = speech = 'Bust';
      tone = 'bust';
      const last = t.darts[t.darts.length - 1];
      const leftBefore = t.before - t.darts.slice(0, -1).reduce((n, d) => n + dartValue(d), 0);
      small = `${bustReason(leftBefore, dartValue(last), last.m === 2)}. ${who} goes back to ${t.before}.`;
    } else if (config.mode === 'x01') {
      big = String(t.scored);
      speech = t.scored === 0 ? 'No score' : big;
      if (t.scored >= 100) tone = 'big';
    } else {
      const unit = config.mode === 'cricket' ? 'mark' : 'hit';
      big = speech = t.marks === 0 ? `No ${unit}s` : `${t.marks} ${unit}${t.marks === 1 ? '' : 's'}`;
    }

    if (config.mode === 'x01' && next.winner === null) {
      const up = next.players[next.current];
      if (checkout(up.score, config.dartsPerTurn ?? 3, config.doubleOut)) speech += `. ${players[next.current].name}, you require ${up.score}`;
    }
    setCall({ big, small, tone, id: Date.now() });
    if (settings.caller) say(speech);
  }

  function throwDart(d: Dart) {
    const next = replay(config, [...live.darts, d]);
    actions.throwDart(d);
    if (settings.sound) thud();
    navigator.vibrate?.(12);
    if (next.turns.length > state.turns.length) announce(next.turns[next.turns.length - 1], next);
  }

  /** A dart the user entered by hand -- clears any camera suggestion first. */
  function manualThrow(d: Dart) {
    clearPendingForManual();
    throwDart(d);
  }

  // The camera relays confident darts; add them through the same path as a tap.
  const det = useDetection();
  useEffect(() => {
    if (!det.incoming) return;
    const d = consumeIncoming();
    if (d) throwDart(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [det.incoming?.id]);

  const now = state.current;
  const active = state.players[now];
  const me = players[now];
  const perTurn = config.dartsPerTurn ?? 3;
  const dartsLeft = perTurn - state.turnDarts.length;
  const route = config.mode === 'x01' ? checkout(active.score, dartsLeft, config.doubleOut) : null;
  const turnTotal = state.turnDarts.reduce((n, d) => n + dartValue(d), 0);
  const upcoming = players.map((_, k) => (now + 1 + k) % players.length).slice(0, -1);
  const unit = config.mode === 'x01' ? 'left' : config.mode === 'cricket' ? 'points' : 'to hit next';
  const unitTip = config.mode === 'x01' ? TIPS.left : config.mode === 'cricket' ? TIPS.cricketPoints : TIPS.clockTarget;
  const sideTip = config.mode === 'x01' ? TIPS.average : config.mode === 'cricket' ? TIPS.mpr : TIPS.onTarget;

  const lastTurn = (i: number) => {
    for (let k = state.turns.length - 1; k >= 0; k--) {
      const t = state.turns[k];
      if (t.leg !== state.leg) break;
      if (t.player === i) return t;
    }
    return null;
  };
  const lastText = (i: number) => {
    const t = lastTurn(i);
    if (config.mode === 'clock') return 'Aiming at';
    if (!t) return '';
    if (t.bust) return 'Bust';
    return `Last ${t.scored}`;
  };

  const sideNote =
    stats[now].turns === 0
      ? ''
      : config.mode === 'x01'
      ? `Average ${fmt1(stats[now].avg)}`
      : config.mode === 'cricket'
          ? `${fmt1(stats[now].mpr)} marks a round`
          : `${Math.round(stats[now].hitRate * 100)}% on target`;

  return (
    <div className="game">
      <header className="game-top">
        <div className="game-title">
          <strong>{modeLabel(config)}</strong>
          <span>{config.legsToWin > 1 ? `Leg ${state.leg + 1}, first to ${config.legsToWin}` : 'One leg'}</span>
        </div>
        <div className="game-tools">
          <button type="button" className="btn btn-ghost" onClick={() => setRulesOpen(true)}>
            Rules
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            role="switch"
            title={TIPS.caller}
            aria-checked={settings.caller}
            onClick={() => actions.setSettings({ caller: !settings.caller })}
          >
            Caller {settings.caller ? 'on' : 'off'}
          </button>
          <button type="button" className="btn btn-ghost" title={TIPS.endNow} aria-expanded={ending} onClick={() => setEnding(!ending)}>
            End now
          </button>
          <button type="button" className="btn btn-ghost" title={TIPS.pause} onClick={onLeave}>
            Pause
          </button>
        </div>
      </header>

      {ending && (
        <div className="confirm end-now" role="status">
          {stop.ok ? (
            <>
              <span>
                End the match after {roundsInLeg(state)} {roundsInLeg(state) === 1 ? 'round' : 'rounds'}
                {config.legsToWin > 1 ? ` of leg ${state.leg + 1}` : ''}? <strong>{players[stop.leader].name}</strong> is ahead
                {config.mode === 'x01' && roundsInLeg(state) > 0 ? ` with ${state.players[stop.leader].score} left` : ''} and wins.
              </span>
              <button type="button" className="btn btn-danger" onClick={() => actions.stopLive()}>
                End match
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setEnding(false)}>
                Keep playing
              </button>
            </>
          ) : (
            <>
              <span>{stop.reason}</span>
              <button type="button" className="btn btn-ghost" onClick={() => setEnding(false)}>
                OK
              </button>
            </>
          )}
        </div>
      )}

      <div className="game-body">
        <section className="score" aria-label="Scores">
          <div className={'now' + (config.mode === 'cricket' ? ' is-cricket' : '')} style={{ '--flight': me.color } as CSSProperties}>
            <div className="now-who">
              <Flight color={me.color} />
              <h2>{me.name}</h2>
              <Legs won={active.legs} needed={config.legsToWin} />
              <span className="now-note">{sideNote && <Tip text={sideTip}>{sideNote}</Tip>}</span>
            </div>
            <div className="now-main">
              <span className="now-score">{headline(state, now)}</span>
              <span className="now-unit">
                {unit}
                <Tip text={unitTip} about={`"${unit}"`} />
              </span>
            </div>
            <div className="slots" aria-label="Darts this turn">
              {Array.from({ length: perTurn }, (_, i) => i).map((i) => {
                const d = state.turnDarts[i];
                return (
                  <span key={i} className={'slot' + (d ? ' is-set' : i === state.turnDarts.length ? ' is-next' : '')}>
                    {d ? dartLabel(d) : ''}
                  </span>
                );
              })}
              {config.mode === 'x01' && (
                <span className="slots-total" title={TIPS.turnTotal}>
                  {turnTotal}
                </span>
              )}
            </div>
            {config.mode === 'x01' && active.score <= (config.doubleOut ? 170 : 180) && (
              <p className="now-hint">
                {route
                  ? `Finish with ${route.map(dartLabel).join(', ')}`
                  : dartsLeft < perTurn
                    ? 'No finish left this turn'
                    : `No ${perTurn}-dart finish from here`}
                <Tip text={route ? TIPS.finishHint : TIPS.noFinish} about="this hint" />
              </p>
            )}
          </div>

          {config.mode === 'cricket' ? (
            <CricketTable state={state} players={players} />
          ) : (
            <ol className="queue">
              {upcoming.map((i) => (
                <li key={players[i].id}>
                  <span className="queue-who">
                    <Flight color={players[i].color} />
                    <span className="queue-name">{players[i].name}</span>
                    <Legs won={state.players[i].legs} needed={config.legsToWin} />
                  </span>
                  <span className="queue-last">{lastText(i)}</span>
                  <span className="queue-score">{headline(state, i)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="throw" aria-label="Enter a dart">
          <div className="throw-area">
            {settings.input === 'board' ? (
              <Dartboard
                onHit={manualThrow}
                turnDarts={state.turnDarts}
                dim={config.mode === 'cricket' ? (n) => !CRICKET_NUMBERS.includes(n) : undefined}
                target={config.mode === 'clock' ? active.target : undefined}
              />
            ) : (
              <Keypad onHit={manualThrow} />
            )}
            {det.pending && (
              <div className="call call-plain detect-chip" role="status">
                <strong>Camera sees {dartLabel({ n: det.pending.n, m: det.pending.m as Dart['m'] })}?</strong>
                <span>{Math.round(det.pending.confidence * 100)}% sure — add it, or tap the board to correct</span>
                <div className="detect-chip-actions">
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={() => {
                      const d = confirmPending();
                      if (d) throwDart(d);
                    }}
                  >
                    Add {dartLabel({ n: det.pending.n, m: det.pending.m as Dart['m'] })}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => dismissPending()}>
                    Dismiss
                  </button>
                </div>
              </div>
            )}
            {call && (
              <div key={call.id} className={`call call-${call.tone}`} role="status">
                <strong>{call.big}</strong>
                <span>{call.small}</span>
              </div>
            )}
          </div>
          <DetectBar det={det} />
          <div className="throw-bar">
            <button type="button" className="btn btn-quiet" onClick={() => manualThrow({ n: 0, m: 0 })}>
              Miss
            </button>
            <button type="button" className="btn btn-quiet" disabled={live.darts.length === 0} onClick={() => actions.undo()}>
              Undo dart
            </button>
            <div className="seg-control" role="group" aria-label="How to enter darts">
              <button type="button" aria-pressed={settings.input === 'board'} onClick={() => actions.setSettings({ input: 'board' })}>
                Board
              </button>
              <button type="button" aria-pressed={settings.input === 'pad'} onClick={() => actions.setSettings({ input: 'pad' })}>
                Keypad
              </button>
            </div>
            <Tip text={TIPS.entering} about="entering darts" />
          </div>
        </section>
      </div>

      {rulesOpen && <RulesSheet mode={config.mode} onClose={() => setRulesOpen(false)} />}
    </div>
  );
}

/** Auto-scoring status, controls, and (in dev) buttons to fake a detected dart. */
function DetectBar({ det }: { det: DetectState }) {
  const dot = det.connected ? 'is-on' : 'is-off';
  const status = det.connected ? 'Camera link' : 'No camera link';
  return (
    <div className="detect-bar" aria-label="Automatic scoring">
      <span className={'detect-dot ' + dot} aria-hidden="true" />
      <span className="detect-status">{status}</span>
      <button
        type="button"
        className="btn btn-ghost"
        role="switch"
        aria-checked={det.enabled}
        onClick={() => detectConfig.setEnabled(!det.enabled)}
      >
        Auto-score {det.enabled ? 'on' : 'off'}
      </button>
      <div className="seg-control" role="group" aria-label="Auto-scoring mode">
        <button type="button" aria-pressed={det.mode === 'auto'} onClick={() => detectConfig.setMode('auto')}>
          Hands-free
        </button>
        <button type="button" aria-pressed={det.mode === 'confirm'} onClick={() => detectConfig.setMode('confirm')}>
          Confirm each
        </button>
      </div>
      {det.last && (
        <span className="detect-last">
          last: {det.last.source} {det.last.n === 0 ? 'miss' : `${['', 'S', 'D', 'T'][det.last.m]}${det.last.n}`} (
          {Math.round(det.last.confidence * 100)}%)
        </span>
      )}
      {import.meta.env.DEV && (
        <span className="detect-sim">
          <button type="button" className="btn btn-quiet" onClick={() => simulateDart(20, 3, 0.95)}>
            Sim T20
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => simulateDart(16, 2, 0.5)}>
            Sim D16 (low)
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => simulateDart(25, 2, 0.9)}>
            Sim Bull
          </button>
        </span>
      )}
    </div>
  );
}

function Marks({ count }: { count: number }) {
  return (
    <svg viewBox="0 0 24 24" className="marks" role="img" aria-label={`${count} of 3`}>
      {count >= 1 && <path d="M6.5 17.5l11-11" />}
      {count >= 2 && <path d="M6.5 6.5l11 11" />}
      {count >= 3 && <circle cx="12" cy="12" r="10" />}
    </svg>
  );
}

function CricketTable({ state, players }: { state: GameState; players: Player[] }) {
  return (
    <div className="table-scroll">
      <table className="cricket">
        <thead>
          <tr>
            <td>
              <Tip text={TIPS.marks} about="the marks" />
            </td>
            {players.map((p, i) => (
              <th key={p.id} scope="col" className={i === state.current ? 'is-now' : ''}>
                <Flight color={p.color} />
                <span>{p.name}</span>
                <Legs won={state.players[i].legs} needed={state.config.legsToWin} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CRICKET_NUMBERS.map((n) => {
            const dead = state.players.every((p) => p.marks[n] >= 3);
            return (
              <tr key={n} className={dead ? 'is-dead' : ''}>
                <th scope="row">{n === 25 ? 'Bull' : n}</th>
                {state.players.map((p, i) => (
                  <td key={i} className={i === state.current ? 'is-now' : ''}>
                    <Marks count={p.marks[n]} />
                  </td>
                ))}
              </tr>
            );
          })}
          <tr className="cricket-points">
            <th scope="row">
              <Tip text={TIPS.cricketPoints}>Points</Tip>
            </th>
            {state.players.map((p, i) => (
              <td key={i} className={i === state.current ? 'is-now' : ''}>
                {p.score}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
