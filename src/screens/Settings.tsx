import { useRef, useState, type ChangeEvent } from 'react';
import { say, thud } from '../lib/sound';
import { actions } from '../lib/store';
import type { Data } from '../lib/types';

export function Settings({ data }: { data: Data }) {
  const file = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { settings } = data;

  function exportBackup() {
    const blob = new Blob([actions.exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dart-night-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setNote({ text: 'Backup downloaded.' });
  }

  async function importBackup(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const error = actions.importJson(await f.text());
    setNote(error ? { text: error, bad: true } : { text: 'Backup restored.' });
  }

  return (
    <div className="page page-narrow">
      <h1 className="display">Settings</h1>

      <section className="block">
        <h2>Sound</h2>
        <div className="setting">
          <div>
            <strong>Caller</strong>
            <span>Reads out each turn's score and what the next player needs.</span>
          </div>
          <button
            type="button"
            className="switch"
            role="switch"
            aria-checked={settings.caller}
            aria-label="Caller"
            onClick={() => {
              actions.setSettings({ caller: !settings.caller });
              if (!settings.caller) say('One hundred and eighty');
            }}
          />
        </div>
        <div className="setting">
          <div>
            <strong>Dart sound</strong>
            <span>A thud each time a dart is entered.</span>
          </div>
          <button
            type="button"
            className="switch"
            role="switch"
            aria-checked={settings.sound}
            aria-label="Dart sound"
            onClick={() => {
              actions.setSettings({ sound: !settings.sound });
              if (!settings.sound) thud();
            }}
          />
        </div>
      </section>

      <section className="block">
        <h2>Your data</h2>
        <p className="muted">
          Players, matches and ratings are saved in a database on the computer running Dart Night, so every phone and
          laptop that opens it sees the same table. Download a backup to keep a copy.
        </p>
        <div className="row">
          <button type="button" className="btn btn-quiet" onClick={exportBackup}>
            Download backup
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => file.current?.click()}>
            Restore from backup
          </button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={importBackup} />
        </div>
        {note && (
          <p className={note.bad ? 'error' : 'ok'} role="status">
            {note.text}
          </p>
        )}
      </section>

      <section className="block">
        <h2>Start over</h2>
        {confirm ? (
          <div className="confirm">
            <span>
              This deletes {data.players.length} players and {data.matches.length} matches for everyone. It can't
              be undone.
            </span>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                actions.reset();
                setConfirm(false);
                setNote({ text: 'Everything deleted.' });
              }}
            >
              Delete everything
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
              Keep my data
            </button>
          </div>
        ) : (
          <button type="button" className="link link-danger" onClick={() => setConfirm(true)}>
            Delete everything
          </button>
        )}
      </section>
    </div>
  );
}
