// Runs the Forge CLI's own client-side linters (manifest schema, scope vs code,
// Teamwork Graph, handlers, dynamic properties) from the installed forge CLI,
// without an app registration. "forge lint" adds a server-side pass that needs
// a registered app id; run that one after forge register.
// Usage: node scripts/forge-lint-local.mjs   (Node 24, forge CLI installed globally)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';

let cliRoot = path.dirname(realpathSync(execFileSync('which', ['forge']).toString().trim()));
while (!existsSync(path.join(cliRoot, 'package.json')) || !cliRoot.endsWith(path.join('@forge', 'cli'))) cliRoot = path.dirname(cliRoot);
const req = createRequire(path.join(cliRoot, 'package.json'));
const shared = await import(req.resolve('@forge/cli-shared'));
const { LintService } = await import(path.join(cliRoot, 'out/service/lint-service.js'));
const lintPkg = await import(req.resolve('@forge/lint'));

const reader = new shared.FileSystemReader();
const configFile = new shared.ConfigFile(reader, new shared.FileSystemWriter());
const statsig = { getDeprecatedRuntimes: async () => [] };
const logger = { info() {}, warn() {}, debug() {}, error() {} };
const service = new LintService(configFile, reader, statsig, undefined);
const { lintResults } = await service.run('default', { fix: false, approveRules: [], linterMode: 'client-side' }, logger);
const schema = await lintPkg.litelint(logger, statsig);
const all = [...lintResults, ...schema];
const count = lintPkg.problemCount(all);
for (const r of all) {
  for (const [kind, rows] of [['error', r.errors], ['warning', r.warnings]]) {
    for (const e of rows) console.log(kind + ' ' + (r.file || '') + ':' + (e.line ?? '?') + ' ' + (e.reference || '') + ' ' + (e.message || e.error || JSON.stringify(e)).split('\n')[0]);
  }
}
console.log('errors=' + count.errors + ' warnings=' + count.warnings);
process.exit(count.errors ? 1 : 0);
