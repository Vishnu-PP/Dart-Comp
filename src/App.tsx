import { useEffect, useMemo, useState } from 'react';
import { startDetection } from './lib/detect';
import { career } from './lib/stats';
import { useData, useOffline } from './lib/store';
import { MatchScreen } from './screens/Game';
import { Matches } from './screens/Matches';
import { Rankings } from './screens/Rankings';
import { Settings } from './screens/Settings';
import { Setup } from './screens/Setup';

type Tab = 'play' | 'table' | 'matches' | 'settings';
const TABS: { id: Tab; label: string }[] = [
  { id: 'play', label: 'Play' },
  { id: 'table', label: 'Table' },
  { id: 'matches', label: 'Matches' },
  { id: 'settings', label: 'Settings' },
];

export default function App() {
  const offline = useOffline();
  useEffect(() => {
    startDetection(); // idempotent; connects the auto-scoring SSE stream
  }, []);
  return (
    <>
      {offline && (
        <p className="offline" role="status">
          Can't reach the computer running Dart Night. Your changes will save when it's back.
        </p>
      )}
      <Screens />
    </>
  );
}

function Screens() {
  const data = useData();
  const [tab, setTab] = useState<Tab>('play');
  const [inMatch, setInMatch] = useState(() => data.live !== null);
  const book = useMemo(() => career(data.matches), [data.matches]);

  if (inMatch && data.live) {
    return (
      <MatchScreen
        data={data}
        onLeave={() => {
          setInMatch(false);
          setTab('play');
        }}
      />
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <button type="button" className="brand" onClick={() => setTab('play')}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="14" fill="var(--board-black)" stroke="var(--bone)" strokeWidth="2" />
            <circle cx="16" cy="16" r="8.5" fill="none" stroke="var(--board-red)" strokeWidth="3" />
            <circle cx="16" cy="16" r="3" fill="var(--board-green)" />
          </svg>
          Dart Night
        </button>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === 'play' && <Setup data={data} book={book} onPlay={() => setInMatch(true)} onSeeTable={() => setTab('table')} />}
        {tab === 'table' && <Rankings data={data} book={book} />}
        {tab === 'matches' && <Matches data={data} book={book} onPlay={() => setTab('play')} />}
        {tab === 'settings' && <Settings data={data} />}
      </main>
    </div>
  );
}
