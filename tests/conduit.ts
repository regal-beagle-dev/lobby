import { execFileSync } from 'node:child_process';

// Playwright runs this once before the browser tests. It starts the real conduit and its
// database from tests/compose.yaml, waits until conduit is ready, and takes them down again
// afterwards. If they were already running, say from `pnpm conduit`, it leaves them running.
const compose = ['compose', '--file', 'tests/compose.yaml'];

export default function startConduit() {
  const alreadyRunning =
    execFileSync('docker', [...compose, 'ps', '--quiet', '--status', 'running', 'conduit'], {
      encoding: 'utf8',
    }).trim() !== '';

  execFileSync('docker', [...compose, 'up', '--detach', '--wait'], { stdio: 'inherit' });

  return () => {
    if (!alreadyRunning) {
      execFileSync('docker', [...compose, 'down', '--volumes'], { stdio: 'inherit' });
    }
  };
}
