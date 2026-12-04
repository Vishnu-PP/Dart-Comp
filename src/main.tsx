import '@fontsource-variable/big-shoulders-display';
import '@fontsource-variable/hanken-grotesk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initStore } from './lib/store';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

function start() {
  initStore().then(
    () =>
      root.render(
        <StrictMode>
          <App />
        </StrictMode>,
      ),
    (e) => {
      console.error(e);
      root.render(
        <div className="page page-narrow">
          <h1 className="display">Can't reach Dart Night</h1>
          <p className="error">
            Players and matches are kept on the computer running Dart Night. Check it's still running, then try again.
          </p>
          <button type="button" className="btn" onClick={start}>
            Try again
          </button>
        </div>,
      );
    },
  );
}

start();
