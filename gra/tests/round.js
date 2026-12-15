'use strict';
const assert = require('node:assert/strict');
const {Round,steps} = require('../game.js');
const {script} = require('../sound.js');
const route = [], lines = [], surfaces = new Set(), cleaned = {};
const game = new Round((event,data)=>{
  if (event==='stage') {
    route.push(data.phase);
    lines.push(...data.lines);
    if(data.phase==='brush') {
      assert.ok(data.lines.includes(data.inner?'surfaceInner':'surfaceOuter'));
      if(!data.inner) assert.ok(data.lines[0].startsWith('quadrant'));
    }
  } else if (event==='clean') {
    cleaned[game.phase]=(cleaned[game.phase]||0)+1;
    if(game.phase==='brush') surfaces.add(data.id+'-'+game.inner);
  } else if (data) lines.push(data);
});

// Drive only the public pointer interface and acknowledge finished prompts.
for(let frame=0;!game.finished && frame<60*360;frame++) {
  if(game.pending) {
    assert.equal(game.progress,1);
    game.advance();
    continue;
  }
  const {x,y}=game.guide;
  if(game.phase==='spit') {
    game.press({x,y});
    game.release();
    assert.ok(game.pending);
    continue;
  }
  const t=frame/60;
  const p=game.phase==='floss'
    ? {x:x+9,y:y+43*Math.sin(6*t)}
    : {x:x+23*Math.sin(5*t),y:y+23*Math.cos(5*t)};
  if(!game.last) game.press(p);
  game.tick(1/60,p);
}
assert.equal(game.phase,'result');
assert.deepEqual(route,steps);
assert.deepEqual(route.slice(-3),['tongue','spit','result']);
assert.equal(route.lastIndexOf('rinse'),0);
assert.equal(surfaces.size,40);
assert.deepEqual(cleaned,{rinse:1,paste:1,brush:40,floss:18,tongue:12,spit:1});
assert.ok(game.activeTime>=120 && game.activeTime<125);
assert.equal(lines.filter(k=>k==='halfway').length,1);
assert.deepEqual(lines.slice(-4),['tongueDone','spitFoam','great','goodbye']);
assert.ok(lines.every(key=>script[key]));
console.log('PASS | '+route.join(' > '));
console.log('40/40 tooth surfaces | 18/18 gaps | 12/12 friends | '+game.activeTime.toFixed(2)+' s active brushing');
