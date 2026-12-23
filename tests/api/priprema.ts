// Pre svih testova: pravi SQL sa demo podacima (isti kao za pravu bazu), bez punjenja baze.
import { execFileSync } from 'node:child_process';

export default function () {
  execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/seed/index.ts', '--samo-sql'], { stdio: 'ignore' });
}
