'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {assets, regular, checkDist, renderPage} = require('./build.cjs');

// Amplify uploads working-tree files, including untracked files. Stage only
// these inputs, never a recursive copy of the developer's working directory.
const sources = [...assets, 'amplify.jsonc', 'package.json', 'package-lock.json',
  'build.cjs', 'preflight.cjs', 'engine.test.js', 'scenarios.test.js',
  'changes.test.js', 'release.test.js'];

function checkRules(root) {
  const rules = fs.readFileSync(regular(path.join(root, '.amplifyignore')), 'utf8')
    .split(/\r?\n/).filter(line => line && !line.startsWith('#'));
  if (rules.shift() !== '/*' || rules.length !== sources.length ||
      !sources.every(name => rules.includes('!/'+name))) {
    throw Error('The Amplify source allowlist does not match the build inputs');
  }
  // This project's amplify.jsonc intentionally uses the JSON subset of JSONC.
  const {deploy} = JSON.parse(fs.readFileSync(regular(path.join(root, 'amplify.jsonc')), 'utf8'));
  if (deploy?.output_directory !== 'dist' || deploy.install !== 'npm ci --ignore-scripts' ||
      deploy.build !== 'npm test && npm run build') {
    throw Error('Amplify settings differ from the offline build. Review before staging.');
  }
}

function stage(root, target) {
  checkRules(root);
  fs.mkdirSync(target);
  for (const name of sources) {
    fs.copyFileSync(regular(path.join(root, name)), path.join(target, name), fs.constants.COPYFILE_EXCL);
  }
}

function artifact(root) {
  if (!checkDist(root)) throw Error('Missing dist/index.html');
  const page = fs.readFileSync(path.join(root, 'dist', 'index.html'));
  if (!page.equals(Buffer.from(renderPage(root)))) throw Error('Stale build. Run npm run build.');
  return page;
}

function preflight(root) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-release-'));
  try {
    const expected = checkDist(root) ? artifact(root) : Buffer.from(renderPage(root));
    for (let i=1; i<=2; i++) {
      const cwd = path.join(temp, 'build-'+i);
      stage(root, cwd);
      const env = { PATH:process.env.PATH, HOME:temp, TMPDIR:temp, TMP:temp, TEMP:temp,
        ...(process.platform==='win32' ? {SystemRoot:process.env.SystemRoot} : {}),
        npm_config_cache:path.join(temp,'cache'), npm_config_offline:'true',
        npm_config_audit:'false', npm_config_fund:'false', npm_config_update_notifier:'false',
        npm_config_userconfig:path.join(temp,'empty-user.npmrc'),
        npm_config_globalconfig:path.join(temp,'empty-global.npmrc') };
      const npm = process.env.npm_execpath;
      for (const args of [['ci','--ignore-scripts'], ['test'], ['run','build']]) {
        execFileSync(npm ? process.execPath : 'npm',npm ? [npm,...args] : args,{cwd,env,stdio:'inherit'});
      }
      if (!artifact(cwd).equals(expected)) throw Error('Clean build differs from the local release');
    }
    console.log('Verified', sources.length, 'source files and two identical offline builds.');
    console.log('dist/index.html',expected.length,'bytes, SHA-256',createHash('sha256').update(expected).digest('hex'));
  } finally {
    fs.rmSync(temp,{recursive:true,force:true});
  }
}

if (require.main === module) preflight(__dirname);
module.exports = {sources, checkRules, stage, artifact};
