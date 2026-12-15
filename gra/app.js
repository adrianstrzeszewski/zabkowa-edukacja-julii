'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const scene = byId('scene'), panel = byId('panel'), sound = byId('sound');
  const caption = byId('caption');
  const voice = new JuliaAudio.Narrator(text => { caption.querySelector('span').textContent = text; });
  const music = new JuliaAudio.Music();
  const transitionSeconds = .75;
  let round = null, pointer = null, point = null, stageDelay = 0, lastTime = 0;
  let request = 0, paused = false, soundAvailable = true;
  const store = {
    read(key) {
      try { return localStorage.getItem('julia.forest.'+key); }
      catch { return null; }
    },
    write(key,value) {
      try { localStorage.setItem('julia.forest.'+key,String(value)); }
      catch { /* The in-memory collection is still available for this visit. */ }
    }
  };
  const saved = Number(store.read('rounds'));
  let rounds = Number.isSafeInteger(saved) && saved>=0 && saved<1e8 ? saved : 0;

  function setSound(on) {
    voice.enable(on);
    music.audible(on);
    sound.setAttribute('aria-label',on?'Wycisz dźwięk':'Włącz dźwięk');
    sound.querySelector('use').setAttribute('href',on?'#soundIcon':'#muteIcon');
  }
  setSound(store.read('quiet')!=='true');
  function unlock() {
    if (!soundAvailable || !voice.enabled) return;
    try {
      music.unlock();
      music.audible(true);
    } catch { soundAvailable = false; }
  }
  sound.onclick = () => {
    const busy = voice.busy;
    setSound(!voice.enabled);
    store.write('quiet',!voice.enabled);
    unlock();
    if (!busy && voice.enabled && round && !round.pending) voice.say(round.instruction);
  };

  function show(screen) {
    for (const id of ['cover','game','win']) byId(id).hidden = screen!==id;
    byId('album').hidden = screen!=='cover';
    byId('pause').hidden = screen!=='game';
    caption.hidden = screen==='cover';
  }

  function release() {
    if (pointer!=null && scene.hasPointerCapture(pointer)) scene.releasePointerCapture(pointer);
    pointer = point = null;
    round?.release();
    if (soundAvailable) music.rub(null);
  }
  function locate(e) {
    const m = scene.getScreenCTM();
    return new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
  }
  scene.addEventListener('pointerdown', e => {
    if (pointer!=null || paused || !round || round.pending || e.button!==0) return;
    e.preventDefault();
    scene.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    point = locate(e);
    round.press(point);
  });
  scene.addEventListener('pointermove', e => {
    if (pointer===e.pointerId) point = locate(e);
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    scene.addEventListener(name, e=>{ if (pointer===e.pointerId) release(); });
  }
  scene.oncontextmenu = e => e.preventDefault();
  window.addEventListener('resize',release);
  window.addEventListener('blur',release);

  function event(type, data) {
    switch (type) {
      case 'stage':
        stageDelay = 0;
        if (data.finished) {
          show('win');
          Scene.prize(rounds%6);
          store.write('rounds',++rounds);
          if (soundAvailable) music.chime('result');
        } else {
          Scene.stage(data);
        }
        voice.say(data.lines);
        break;
      case 'clean':
        Scene.burst(data);
        if (soundAvailable) music.chime(round.phase,round.work.filter(v=>v===1).length);
        break;
      case 'hint':
        if (voice.busy) return false;
        voice.say([data]);
        return true;
      case 'complete':
        if (!round.continuesBrushing) release();
        stageDelay = transitionSeconds;
        if (data) voice.say([data]);
        break;
    }
  }

  function frame(time) {
    if (!round || paused) return;
    const dt = lastTime ? Math.min((time-lastTime)/1000,JuliaGame.rules.maxFrame) : 0;
    lastTime = time;
    voice.tick(dt);
    if (!round.finished) {
      round.tick(dt,point);
      Scene.frame(round,point,round.pending ? 1-stageDelay/transitionSeconds : 0);
      const moving = !!round.contact && !round.pending && round.phase!=='floss';
      if (soundAvailable) music.rub(moving ? round.phase : null,voice.busy);
      if (round.pending) {
        stageDelay-=dt;
        if (stageDelay<=0 && !voice.busy) {
          round.advance();
          if (point) round.press(point);
        }
      }
    }
    request = requestAnimationFrame(frame);
  }

  function start() {
    cancelAnimationFrame(request);
    voice.reset();
    unlock();
    show('game');
    round = new JuliaGame.Round(event,rounds>0);
    lastTime = 0;
    request = requestAnimationFrame(frame);
  }

  function home() {
    cancelAnimationFrame(request);
    release();
    round = null;
    voice.reset();
    paused = false;
    panel.close();
    show('cover');
  }

  function openPanel(album) {
    release();
    paused = true;
    cancelAnimationFrame(request);
    voice.pause(true);
    music.audible(false);
    byId('heading').textContent = album ? 'Moje naklejki' : 'Pauza';
    const collection = byId('collection');
    collection.hidden = !album;
    panel.querySelector('.home').hidden = album;
    panel.querySelector('.resume').hidden = album;
    panel.querySelector('.close').hidden = !album;
    if (album) {
      collection.innerHTML = Art.repeats(6,i=>'<svg viewBox="-76 -87 152 158" aria-hidden="true">'+
        (i<rounds ? Art.badge(i) : Art.oval(0,0,66,66,'#c7e4dc')+Art.use('starIcon',-30,-30))+'</svg>');
      collection.setAttribute('aria-label','Zebrano '+Math.min(rounds,6)+' z 6 naklejek');
    }
    panel.showModal();
  }
  function resume() {
    paused = false;
    panel.close();
    voice.pause(false);
    music.audible(voice.enabled);
    if (round) {
      lastTime=0;
      request = requestAnimationFrame(frame);
    }
  }
  byId('play').onclick = start;
  document.querySelector('.again').onclick = start;
  document.querySelectorAll('.home').forEach(button=>{button.onclick = home;});
  byId('album').onclick = () => openPanel(true);
  byId('pause').onclick = () => openPanel(false);
  panel.querySelector('.resume').onclick = resume;
  panel.querySelector('.close').onclick = resume;
  panel.oncancel = e=>{e.preventDefault(); resume();};
  caption.onclick = () => {
    if (!round || round.pending || voice.busy) return;
    voice.say(round.instruction);
  };
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && round && !paused) openPanel(false);
  });
})();
