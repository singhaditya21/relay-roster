'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {build, renderPage} = require('./build.cjs');
const {sources, stage, checkRules, artifact} = require('./preflight.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-test-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  for (const file of sources) fs.copyFileSync(path.join(__dirname,file),path.join(root,file));
  fs.writeFileSync(path.join(root,'.amplifyignore'),'/*\n'+sources.map(f=>'!/'+f).join('\n'));
  return root;
}

test('clean rebuilds produce only the deterministic static page', t => {
  const root = fixture(t);
  build(root);
  const first = artifact(root);
  build(root);
  assert.deepEqual(fs.readdirSync(path.join(root,'dist')),['index.html']);
  assert.deepEqual(artifact(root),first);
  const text = first.toString();
  assert.doesNotMatch(text,/<!-- (STYLE|APP) -->/);
  assert.match(text,/<script>[^]*<\/script>/);
  assert.match(text,/<style>[^]*<\/style>/);
  fs.appendFileSync(path.join(root,'style.css'),'\n/* deliberate change */');
  assert.throws(()=>artifact(root),/Stale build/);
});

test('unexpected files and directories block a build without destroying them', t => {
  const root = fixture(t);
  build(root);
  const old = path.join(root,'dist','old.txt');
  fs.writeFileSync(old,'synthetic');
  assert.throws(()=>build(root),/Unexpected files/);
  assert.throws(()=>artifact(root),/Unexpected files/);
  assert.equal(fs.readFileSync(old,'utf8'),'synthetic');
  fs.unlinkSync(old);
  fs.mkdirSync(path.join(root,'dist','unexpected'));
  assert.throws(()=>build(root),/Unexpected files/);
});

test('links cannot redirect output or smuggle another file into the release', t => {
  const root = fixture(t);
  const other = path.join(root,'outside');
  fs.mkdirSync(other);
  const dest = path.join(root,'dist');
  fs.symlinkSync(other,dest,process.platform==='win32'?'junction':'dir');
  assert.throws(()=>build(root),/directory/);
  assert.deepEqual(fs.readdirSync(other),[]);
  fs.unlinkSync(dest);
  fs.mkdirSync(dest);
  const keep = path.join(root,'keep.txt');
  fs.writeFileSync(keep,'unchanged');
  fs.linkSync(keep,path.join(dest,'index.html'));
  assert.throws(()=>build(root),/regular file/);
  assert.equal(fs.readFileSync(keep,'utf8'),'unchanged');
  fs.linkSync(path.join(root,'app.js'),path.join(root,'extra.js'));
  assert.throws(()=>renderPage(root),/regular file/);
});

test('synthetic private files stay out of the staged sources and static page', t => {
  const root = fixture(t), copy = path.join(root,'source');
  for (const name of ['.env.synthetic','unplanned.csv','.agents/local.txt','dist-previews/draft.png',
      'toolkit-install.txt','notes.md','.secrets/sample.txt','dist/stale.txt']) {
    fs.mkdirSync(path.dirname(path.join(root,name)),{recursive:true});
    fs.writeFileSync(path.join(root,name),'SYNTHETIC_PRIVATE_MARKER');
  }
  stage(root,copy);
  assert.deepEqual(fs.readdirSync(copy).sort(),[...sources].sort());
  build(copy);
  assert.ok(!artifact(copy).includes('SYNTHETIC_PRIVATE_MARKER'));
});

test('refuse an expanded source upload or a changed publishing directory', t => {
  const root = fixture(t);
  const rules = path.join(root,'.amplifyignore');
  const original = fs.readFileSync(rules);
  fs.appendFileSync(rules,'\n!/private.txt');
  assert.throws(()=>checkRules(root),/allowlist/);
  fs.writeFileSync(rules,original);
  const config = path.join(root,'amplify.jsonc');
  fs.writeFileSync(config,fs.readFileSync(config,'utf8').replace('"dist"','"."'));
  assert.throws(()=>checkRules(root),/settings/);
});

test('template marker mistakes and embedded closing tags fail the build', t => {
  const root=fixture(t);
  const template=path.join(root,'index.html');
  const original=fs.readFileSync(template,'utf8');
  fs.writeFileSync(template,original+'<!-- STYLE -->');
  assert.throws(()=>build(root),/exactly one/);
  fs.writeFileSync(template,original.replace('<!-- APP -->',''));
  assert.throws(()=>build(root),/exactly one/);
  fs.writeFileSync(template,original);
  fs.appendFileSync(path.join(root,'style.css'),'</style>');
  assert.throws(()=>build(root),/closing tag/);
});
