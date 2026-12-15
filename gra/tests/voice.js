'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {source,script} = require('../sound.js');
const root = path.join(__dirname,'..');
const files = fs.readdirSync(path.join(root,'voice')).filter(name=>name.endsWith('.mp3'));
const logic = fs.readFileSync(path.join(root,'game.js'),'utf8');
const notes = fs.readFileSync(path.join(root,'DO-NAGRANIA.md'),'utf8');
assert.ok(notes.includes('| `spitFoam` | '+script.spitFoam+' |'));
assert.equal(Object.keys(script).length,31);
const recorded = Object.keys(script).filter(key=>key!=='spitFoam' || files.includes(path.basename(source(key))));
assert.deepEqual(files.sort(),recorded.map(key=>path.basename(source(key))).sort());
for (const [key,text] of Object.entries(script)) {
  assert.ok(text && logic.includes("'"+key+"'"),'Unused line '+key);
  if(!recorded.includes(key)) continue;
  const buffer = fs.readFileSync(path.join(root,source(key)));
  const start = buffer.toString('ascii',0,3)==='ID3'
    ? 10 + buffer.subarray(6,10).reduce((size,b)=>size*128+b,0) : 0;
  assert.ok(buffer.length>start+1024 && buffer[start]===255 && (buffer[start+1]&0xe0)===0xe0,key);
}
console.log('PASS | '+recorded.length+' MP3 files referenced with MPEG frame headers | spitFoam script verified');
