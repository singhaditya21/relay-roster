'use strict';
const fs = require('node:fs');
const path = require('node:path');

const assets = ['index.html', 'style.css', 'engine.js', 'scenarios.js', 'app.js'];

// Do not follow links out of the release directory or overwrite linked files.
function regular(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1) throw Error('Expected an unlinked regular file');
  return file;
}

function renderPage(root) {
  const [template, css, ...scripts] = assets.map(name =>
    fs.readFileSync(regular(path.join(root, name)), 'utf8'));
  const js = scripts.join('\n');
  if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw Error('Unexpected closing tag');
  for (const marker of ['<!-- STYLE -->', '<!-- APP -->']) {
    if (template.split(marker).length !== 2) throw Error('Expected exactly one '+marker);
  }
  return template.replace('<!-- STYLE -->', () => '<style>'+css+'</style>')
    .replace('<!-- APP -->', () => '<script>'+js+'</script>');
}

function checkDist(root) {
  const dir = path.join(root, 'dist');
  const stat = fs.lstatSync(dir, {throwIfNoEntry:false});
  if (!stat) return false;
  if (!stat.isDirectory()) throw Error('dist must be a directory, not a link');
  const files = fs.readdirSync(dir);
  if (!files.length) return false;
  if (files.length !== 1 || files[0] !== 'index.html') {
    throw Error('Unexpected files in dist. Review them and rebuild in an empty directory.');
  }
  regular(path.join(dir, 'index.html'));
  return true;
}

function build(root) {
  const page = renderPage(root);
  checkDist(root);
  fs.mkdirSync(path.join(root, 'dist'), {recursive:true});
  fs.writeFileSync(path.join(root, 'dist', 'index.html'), page);
  return Buffer.byteLength(page);
}

if (require.main === module) console.log('Built static dist/index.html', build(__dirname), 'bytes');
module.exports = { assets, regular, renderPage, checkDist, build };
