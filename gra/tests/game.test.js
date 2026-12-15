'use strict';
const assert = require('node:assert/strict');
const {Round, steps, rules, rows, gaps, friends, tube, cup} = require('../game.js');
const {Narrator, script} = require('../sound.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (error) { console.error(name); throw error; }
}

function at(index, emit) {
  const round = new Round(emit);
  round.index = index - 1;
  round.enter();
  return round;
}

function motion(round, seconds, fn, rate=60) {
  round.press(fn(0));
  for (let i=1;i<=rate*seconds;i++) round.tick(1/rate,fn(i/rate));
}
const circle = t => s=>({x:t.x+24*Math.sin(s*5),y:t.y+24*Math.cos(s*5)});

test('each surface has four groups of five including the correct side',()=>{
  for (const row of rows) {
    for (let i=0;i<4;i++) {
      const group = row.filter(t=>t.quadrant===i);
      assert.equal(group.length,5);
      assert.ok(group.every(t=>t.upper===(i<2) && (t.x>550)===(i===0||i===3)));
    }
  }
  assert.notDeepEqual(rows[0],rows[1]);
  assert.equal(gaps.length,18);
  assert.equal(new Set(gaps.map(t=>t.x+','+t.y)).size,18);
});

test('floss markers follow the midpoints of both curved rows',()=>{
  for (const gap of gaps) {
    const left=gap.id+Math.floor(gap.id/9);
    const a=rows[0][left], b=rows[0][left+1];
    assert.equal(gap.upper,a.upper);
    assert.equal(gap.x,(a.x+b.x)/2);
    assert.equal(gap.y,(a.y+b.y)/2);
  }
});

test('slightly larger circles still clean just one tooth on either surface',()=>{
  for (let index=2;index<10;index++) {
    for (let i=0;i<5;i++) {
      const r=at(index), t=r.targets[i];
      motion(r,4,s=>({x:t.x+30*Math.sin(s*5),y:t.y+30*Math.cos(s*5)}));
      assert.deepEqual(r.work,r.targets.map((_,j)=>Number(j===i)));
    }
  }
});

test('off-centre strokes still reach the outer targets without assist',()=>{
  for (let index=2;index<12;index++) {
    const r=at(index);
    const t=r.targets.reduce((a,b)=>Math.abs(a.x-550)>Math.abs(b.x-550)?a:b);
    const offset={brush:60,floss:57,tongue:75}[r.phase];
    const x=t.x+Math.sign(t.x-550)*offset;
    motion(r,.2,s=>({x,y:t.y+10*Math.sin(s*8)}));
    assert.ok(r.work[r.targets.indexOf(t)]>0);
    assert.equal(r.assisted,false);
  }
});

test('no stage can be skipped or completed by leaving the device',()=>{
  for (let index=0;index<steps.indexOf('result');index++) {
    const round = at(index);
    for(let i=0;i<2400;i++) round.tick(.09,null);
    round.advance();
    assert.equal(round.index,index);
    assert.equal(round.progress,0);
    assert.equal(round.pending,false);
  }
});

test('water stays in the glass outside the mouth',()=>{
  const r = new Round();
  motion(r,6,()=>({x:10,y:12}));
  assert.equal(r.progress,0);
  motion(r,rules.waterSeconds,()=>cup);
  assert.ok(r.pending);
  assert.equal(r.progress,1);
});

test('rinse can also be completed with taps',()=>{
  const r = new Round();
  for(let i=0;i<10;i++) { r.press(cup); r.release(); }
  assert.ok(r.pending);
});

test('paste requires the tube and accepts a drag or a tap',()=>{
  const r=at(1);
  r.press(cup);
  assert.equal(r.progress,0);
  r.tick(.02,tube);
  assert.ok(r.pending);
  const tap=at(1);
  tap.press({x:630,y:560});
  assert.ok(tap.pending);
});

test('pressing still, releasing or missing does not brush',()=>{
  const r=at(2);
  motion(r,4,()=>r.guide);
  r.release();
  r.tick(.1,r.guide);
  motion(r,5,circle(rows[0][1]));
  assert.equal(r.progress,0);
  r.press({x:NaN,y:Infinity});
  r.tick(Infinity,r.guide);
  assert.equal(r.progress,0);
});

test('a single tooth cannot clean the row',()=>{
  const r=at(2);
  motion(r,12,circle(r.guide));
  assert.deepEqual(r.work,[1,0,0,0,0]);
  assert.equal(r.guide,r.targets[1]);
});

test('frame rate does not set the pace',()=>{
  for (const hz of [24,30,60,90,120,144]) {
    const r=at(2);
    motion(r,1.5,circle(r.guide),hz);
    assert.ok(Math.abs(r.work[0]-.5)<.004);
  }
});

test('60 Hz input still counts on a 120 Hz screen',()=>{
  const r=at(2);
  const p=circle(r.guide);
  motion(r,1.5,s=>p(Math.floor(s*60)/60),120);
  assert.ok(Math.abs(r.work[0]-.5)<.004);
});

test('a suspended frame cannot complete a tooth',()=>{
  const r=at(2);
  const p=circle(r.guide);
  r.press(p(0));
  r.tick(120,p(1));
  assert.ok(r.progress>0 && r.progress<.01);
});

test('sideways scrubbing is slower and calls for circles',()=>{
  const hints=[];
  const r=at(2,(type,key)=>{if(type==='hint') hints.push(key);});
  const t=r.guide;
  motion(r,2,s=>({x:t.x+18*Math.sin(s*9),y:t.y}));
  assert.deepEqual(hints,['circles']);
  assert.ok(r.work[0]<.6);
});

test('idle assist enlarges reach without adding progress',()=>{
  const r=at(2);
  const fn=s=>({x:r.guide.x-72,y:r.guide.y+16*Math.sin(10*s)});
  motion(r,1,fn);
  assert.equal(r.progress,0);
  motion(r,7,fn);
  assert.ok(r.progress>0);
});

test('floss locks and requires vertical travel',()=>{
  const r=at(10), {x,y}=gaps[0];
  motion(r,1,s=>({x:x+s*49,y}));
  assert.equal(r.progress,0);
  motion(r,.5,s=>({x:x+s*95,y:y-40+170*s}));
  assert.equal(r.work[0],1);
  assert.equal(r.work.at(-1),0);
});

test('tongue requires motion and a friend only leaves once',()=>{
  let n=0;
  const r=at(11,type=>{if(type==='clean') n++;});
  motion(r,2,()=>friends[0]);
  assert.equal(r.progress,0);
  motion(r,3,circle(friends[0]));
  assert.equal(n,1);
  assert.equal(r.work[0],1);
});

test('spitting needs one fresh tap and completes only once before the reward',()=>{
  let completions=0;
  const r=at(steps.indexOf('spit'),name=>{if(name==='complete') completions++;});
  assert.deepEqual(r.instruction,['spitFoam']);
  const foam=r.guide;
  r.press({x:10,y:12});
  for(let i=0;i<60;i++) r.tick(1/60,{x:foam.x+i,y:foam.y});
  r.release();
  r.advance();
  assert.equal(r.phase,'spit');
  assert.equal(r.progress,0);
  r.press(foam);
  r.release();
  r.press(foam);
  assert.equal(completions,1);
  assert.ok(r.pending && !r.finished);
  r.advance();
  assert.ok(r.finished);
});

test('handoff announces a single confirmation and waits',()=>{
  const events=[];
  const r=at(1,(name,key)=>{if(name==='complete') events.push(key);});
  r.press(tube); r.press(tube); r.tick(.04,tube);
  assert.deepEqual(events,['pasteReady']);
  assert.equal(r.phase,'paste');
  r.advance(); r.advance();
  assert.equal(r.index,2);
  assert.equal(r.progress,0);
});

function voiceFixture() {
  const said=[];
  const audio={play:()=>Promise.resolve(), pause(){}};
  return {said,audio,voice:new Narrator(text=>said.push(text),audio)};
}

test('speech finishes in order including pause and queued confirmation',()=>{
  const {voice,audio,said}=voiceFixture();
  voice.say(['welcome','rinse']);
  voice.say(['rinseDone']);
  voice.pause(true);
  voice.tick(20);
  assert.equal(said.length,1);
  voice.pause(false);
  for(const key of ['welcome','rinse','rinseDone']) {
    assert.equal(said.at(-1),script[key]);
    audio.onended();
    voice.tick(2);
  }
  assert.ok(!voice.busy);
});

test('mute and missing audio retain captions and allow progress',()=>{
  const {voice,audio,said}=voiceFixture();
  voice.say(['welcome','rinse']);
  audio.onerror();
  voice.tick(2);
  voice.enable(false);
  voice.tick(2);
  assert.deepEqual(said,[script.welcome,script.rinse]);
  assert.equal(voice.busy,false);
  voice.enable(true);
  voice.say(['floss']);
  voice.tick(16);
  assert.equal(voice.busy,false);
});

test('missing spit recording leaves the instruction visible and releases the narrator',()=>{
  const {voice,audio,said}=voiceFixture();
  voice.say(['spitFoam']);
  assert.equal(audio.src,'voice/julia.spitFoam.mp3');
  audio.onerror();
  voice.tick(2);
  assert.equal(said.at(-1),'Teraz wypluj pianę, ale nie płucz buzi!');
  assert.equal(voice.busy,false);
  voice.say(['great']);
  assert.equal(said.at(-1),script.great);
});

test('old media callbacks cannot end a newer instruction',()=>{
  const {voice,audio}=voiceFixture();
  voice.say(['welcome']);
  const stale=audio.onended;
  voice.reset();
  voice.say(['floss']);
  stale();
  voice.tick(3);
  assert.ok(voice.busy);
});

console.log('PASS | '+passed+' logic and narration tests');
