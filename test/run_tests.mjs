import esbuild from 'esbuild';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testEntry = path.join(__dirname, 'forward_email.test.ts');
const bundleOut = path.join('/tmp', 'email-ui-dist-test.mjs');

await esbuild.build({
  entryPoints: [testEntry],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundleOut,
});

const proc = spawn(process.execPath, ['--test', bundleOut], {
  stdio: 'inherit',
});

proc.on('exit', (code) => {
  process.exit(code ?? 0);
});
