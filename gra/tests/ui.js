'use strict';
// A narrow browser double for the classic-script wiring. No layout or audio decoding.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html = read('index.html');
const nodes = new Map(), storage = new Map();
let callback, time=0, capture=null, game;
class Element {
  constructor() { this.children=[]; this.events={}; this.attributes={}; }
  set innerHTML(markup) {
    this.html=markup;
    for(const [,id] of markup.matchAll(/\bid="([^"]+)"/g)) nodes.set(id,new Element());
    this.spots=Array.from(markup.matchAll(/class="dirt"/g),()=>{
      const spot=new Element();
      spot.nextElementSibling=new Element();
      return spot;
    });
  }
  get innerHTML(){return this.html;}
  getElementById(id) { return nodes.get(id)||null; }
  querySelector(q) {
    if(!nodes.has(q)) nodes.set(q,new Element());
    return nodes.get(q);
  }
  querySelectorAll(q) {return q==='.dirt'?this.spots:[this.querySelector(q)];}
  setAttribute(k,v) {this.attributes[k]=v;}
  addEventListener(name,fn){this.events[name]=fn;}
  setPointerCapture(id){capture=id;}
  hasPointerCapture(id){return capture===id;}
  releasePointerCapture(){capture=null;}
  getScreenCTM(){return {inverse:()=>({})};}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
const document=new Element();
document.innerHTML=html;
const context=vm.createContext({
  document,window:new Element(),matchMedia:()=>({matches:true}),
  DOMPoint:class {constructor(x,y){this.x=x;this.y=y;} matrixTransform(){return this;}},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  Audio:class {play(){return Promise.resolve();} pause(){}},
  requestAnimationFrame:fn=>{callback=fn; return 1;},cancelAnimationFrame:()=>{callback=null;}
});
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g)) {
  vm.runInContext(read(file),context,{filename:file});
  if(file==='game.js') {
    context.observe=round=>{game=round;};
    vm.runInContext('JuliaGame.Round=class extends JuliaGame.Round {constructor(...args){super(...args);observe(this);}}',context);
  }
}
const get=id=>document.getElementById(id);
const scene=get('scene');
get('sound').onclick();
assert.equal(storage.get('julia.forest.quiet'),'true');
get('play').onclick();
get('pause').onclick();
assert.equal(callback,null);
document.querySelector('.resume').onclick();
assert.ok(callback);
const frames=30;
let spitTaps=0;
for(let i=0;i<frames*240 && !game.finished;i++) {
  if(!game.pending) {
    if(game.phase==='spit') {
      assert.equal(capture,null);
      assert.equal(storage.has('julia.forest.rounds'),false);
      assert.equal(get('win').hidden,true);
      assert.equal(get('caption').querySelector('span').textContent,'Teraz wypluj pianę, ale nie płucz buzi!');
      assert.equal((get('trail').innerHTML.match(/class="done"/g)||[]).length,8);
      assert.match(get('trail').innerHTML,/class="now"/);
      assert.doesNotMatch(scene.innerHTML,/id="fill"/);
      assert.equal(get('wave').attributes.visibility,'hidden');
      assert.equal(get('spitFoam').attributes.visibility,'visible');
      spitTaps++;
    }
    const {x,y}=game.guide;
    const a=5*i/frames;
    const e={button:0,pointerId:1,clientX:x+21*Math.sin(a),clientY:y+33*Math.cos(a),preventDefault(){}};
    scene.events[capture ? 'pointermove':'pointerdown'](e);
  }
  callback(time+=1000/frames);
  if(game.phase==='spit' && game.pending) assert.equal(get('spitFoam').attributes.visibility,'hidden');
}
assert.equal(spitTaps,1);
assert.ok(game.finished);
assert.equal(get('win').hidden,false);
assert.equal(storage.get('julia.forest.rounds'),'1');
assert.ok(get('sticker').innerHTML.includes('path'));
document.querySelector('.home').onclick();
assert.equal(callback,null);
get('album').onclick();
assert.ok(get('panel').open);
assert.equal(get('collection').attributes['aria-label'].includes('1 z 6'),true);
console.log('PASS | classic scripts, mute, pause, pointer round, reward, album (DOM doubles)');
