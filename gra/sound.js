'use strict';

const JuliaAudio = (() => {
  const script = {
    welcome: 'Cześć! Jestem Julia. Umyjemy razem ząbki?',
    rinse: 'Teraz woda! Wypłucz buzię.',
    rinseDone: 'Wypłukane! Buzia świeża i czysta.',
    needPaste: 'Najpierw pasta! Dotknij tubki szczoteczką.',
    pasteReady: 'Super! Teraz możemy myć ząbki.',
    pasteEmpty: 'Pasta się skończyła. Nabierz nowej z tubki!',
    noPasteWarning: 'Samą szczoteczką nie doczyścisz. Weź pastę!',
    brushStart: 'Zaczynamy! Rysuj małe kółeczka na każdym ząbku.',
    circles: 'Rysuj małe kółeczka, tak jak ja!',
    sweep: 'Zamiataj od dziąsełka w stronę końca ząbka.',
    gums: 'Delikatnie przy dziąsełkach!',
    quadrantUpperRight: 'Teraz górne ząbki po prawej stronie.',
    quadrantUpperLeft: 'Teraz górne ząbki po lewej stronie.',
    quadrantLowerLeft: 'Teraz dolne ząbki po lewej stronie.',
    quadrantLowerRight: 'Teraz dolne ząbki po prawej stronie.',
    surfaceOuter: 'Myjemy ząbki z przodu — te, które widać w uśmiechu.',
    surfaceInner: 'A teraz od środka! Obróć szczoteczkę na stronę języka.',
    halfway: 'Połowa za nami! Świetnie ci idzie.',
    keepGoing: 'Jeszcze troszkę! Dasz radę.',
    almostThere: 'Tutaj został jeszcze malutki brudzik.',
    praise: 'O, ładnie! Tak trzymaj.',
    disclose: 'Patrz! Ta farbka pokazuje, gdzie jeszcze jest brud.',
    floss: 'Między ząbkami szczoteczka nie wejdzie. Bierzemy nitkę!',
    flossDone: 'Gotowe! Między ząbkami czyściutko.',
    tongue: 'Na języku też mieszkają bakterie. Wyszczotkujmy go.',
    tongueDone: 'Język umyty! Brawo.',
    spitFoam: 'Teraz wypluj pianę, ale nie płucz buzi!',
    great: 'Pięknie! Ząbki aż lśnią.',
    almost: 'Prawie! Zostało jeszcze kilka miejsc.',
    tryAgain: 'Spróbujmy jeszcze raz, razem nam się uda.',
    goodbye: 'Pamiętaj: myjemy ząbki dwa razy dziennie. Do zobaczenia!'
  };
  const source = key => 'voice/julia.' + key + '.mp3';

  // Reuse the media element unlocked by Play. Local media needs no fetch or CORS.
  class Narrator {
    constructor(caption, audio = new Audio()) {
      this.audio = audio;
      this.caption = caption;
      this.enabled = true;
      this.reset();
    }
    reset() {
      this.audio.pause();
      this.audio.onended = this.audio.onerror = null;
      this.queue = [];
      this.current = null;
      this.paused = false;
    }
    get busy() { return !!this.current || this.queue.length > 0; }

    say(keys) {
      this.queue.push(...keys);
      if (!this.current) this.next();
    }
    next() {
      this.current = null;
      if (!this.queue.length) return;
      const key = this.queue.shift();
      const line = this.current = {key, elapsed:0, waiting:true};
      this.caption(script[key]);
      const end = () => { line.waiting = false; };
      this.audio.onended = end;
      this.audio.onerror = end;
      if (!this.enabled) return end();
      this.audio.src = source(key);
      this.play(line);
    }
    play(line) {
      this.audio.play().catch(() => {
        if (this.current === line && !this.paused) line.waiting = false;
      });
    }
    tick(dt) {
      const line = this.current;
      if (!line || this.paused) return;
      line.elapsed += dt;
      // A damaged or unplayable file must never trap the player.
      if (line.elapsed > 14 || (!line.waiting && line.elapsed > 1.15)) {
        this.audio.pause();
        this.next();
      }
    }
    pause(value) {
      this.paused = value;
      if (value) this.audio.pause();
      else if (this.current?.waiting && this.enabled) this.play(this.current);
    }
    enable(value) {
      this.enabled = value;
      if (!value) {
        this.audio.pause();
        if (this.current) this.current.waiting = false;
      } else if (this.current) {
        this.queue.unshift(this.current.key);
        this.next();
      }
    }
  }

  class Music {
    unlock() {
      if (!window.AudioContext) return;
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext();
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);
        const data = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = data.getChannelData(0);
        for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
        const noise = ctx.createBufferSource();
        noise.buffer = data;
        noise.loop = true;
        this.filter = ctx.createBiquadFilter();
        this.filter.type = 'bandpass';
        this.gain = ctx.createGain();
        this.gain.gain.value = 0;
        noise.connect(this.filter).connect(this.gain).connect(this.master);
        noise.start();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(()=>{});
    }
    audible(value) {
      if (this.master) this.master.gain.value = value ? 1 : 0;
    }
    rub(type, speaking) {
      if (!this.ctx) return;
      if (!this.rubbing && !type) return;
      this.rubbing = !!type;
      const now = this.ctx.currentTime;
      const level = !type ? 0 : speaking ? .036 : .085;
      this.filter.frequency.setTargetAtTime(type==='rinse' ? 650 : 2250 + 500*Math.sin(now*13),now,.03);
      this.gain.gain.setTargetAtTime(level,now,.04);
    }
    chime(kind, n=0) {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const scale = [392,494,587,659,784,988,1175];
      const notes = kind==='result' ? [392,494,587,784,988,1175,1568] :
        kind==='tongue' ? [523,784] : kind==='floss' ? [scale[(n-1)%scale.length]] :
        kind==='brush' ? [scale[n-1]] : [523,659];
      notes.forEach((f,i)=>{
        const start = ctx.currentTime+i*(kind==='result' ? .14 : .06);
        const oscillator = ctx.createOscillator(), gain = ctx.createGain();
        oscillator.frequency.setValueAtTime(kind==='tongue'?f/2:f,start);
        oscillator.frequency.exponentialRampToValueAtTime(f,start+.055);
        gain.gain.setValueAtTime(0,start);
        gain.gain.linearRampToValueAtTime(kind==='brush' ? .028 : .065,start+.012);
        gain.gain.exponentialRampToValueAtTime(.0001,start+.48);
        oscillator.connect(gain).connect(this.master);
        oscillator.start(start);
        oscillator.stop(start+.5);
      });
    }
  }
  return {script,source,Narrator,Music};
})();
if (typeof module !== 'undefined') module.exports = JuliaAudio;
