'use strict';

// Coordinates are shared by hit testing, the animated example and the illustration.
const JuliaGame = (() => {
  const quadrants = ['quadrantUpperRight', 'quadrantUpperLeft', 'quadrantLowerLeft', 'quadrantLowerRight'];
  const rules = Object.freeze({
    toothSeconds: 3, tongueSeconds: .65, waterSeconds: 3,
    flossTravel: 78, minSpeed: 54, maxFrame: .09,
    reminder: 12, assistAfter: 6, hintInterval: 12
  });
  const steps = ['rinse', 'paste', ...Array(8).fill('brush'), 'floss', 'tongue', 'spit', 'result'];
  const count = (n, fn) => Array.from({length: n}, (_, i) => fn(i));
  const teeth = inner => count(20, id => {
    const col = id % 10, upper = id < 10, side = col < 5 ? -1 : 1;
    const edge = Math.abs(col - 4.5) - .5;
    // Both views meet at the back teeth. The front teeth frame a wider opening.
    const bend = edge * (edge + 1) / 20;
    const inset = inner ? 18 * (1 - bend) : 0;
    const y = upper ? 350 + 24 * bend + inset : 538 - 60 * bend - inset;
    return {
      id, x: 550 + (col - 4.5) * 68, y, upper, edge,
      quadrant: upper ? (side > 0 ? 0 : 1) : (side > 0 ? 3 : 2)
    };
  });
  const rows = [teeth(false), teeth(true)];
  const gaps = rows[0].filter(t => t.id % 10 !== 9).map((t, id) => {
    const next = rows[0][t.id + 1];
    return {id, x: (t.x + next.x)/2, y: (t.y + next.y)/2, upper: t.upper};
  });
  const friends = [[372,422],[490,415],[610,415],[728,422],[310,503],[430,498],
    [550,493],[670,498],[790,503],[430,577],[550,583],[670,577]]
    .map(([x,y],id) => ({x,y,id}));
  const tube = {x: 699, y: 407};
  const cup = {x: 550, y: 432};
  const foam = {x: 550, y: 375};
  const clamp = x => Math.max(0, Math.min(1, x));
  const distance = (a,b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mean = values => values.reduce((a,b) => a+b, 0) / values.length;
  const isPoint = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);

  class Round {
    constructor(emit = () => {}, returning = false) {
      this.returning = returning;
      this.emit = emit;
      this.index = -1;
      this.elapsed = 0;
      this.activeTime = 0;
      this.hintAt = 0;
      this.enter();
    }

    get phase() { return steps[this.index]; }
    get quadrant() { return this.phase === 'brush' ? Math.floor((this.index-2)/2) : -1; }
    get inner() { return this.phase === 'brush' && this.index % 2 === 1; }
    get progress() { return this.finished ? 1 : mean(this.work); }
    get finished() { return this.phase === 'result'; }
    get continuesBrushing() { return this.phase === 'brush' && steps[this.index+1] === 'brush'; }
    get marker() {
      if (this.index < 2) return this.index;
      return this.phase === 'brush' ? 2 + this.quadrant : this.index - 4;
    }

    enter() {
      this.index++;
      this.release();
      this.idle = this.age = this.horizontal = this.onGums = this.missed = 0;
      this.pending = false;
      this.remindAt = rules.reminder;
      this.encouraged = false;
      this.assisted = false;
      this.sweep = false;
      this.exampleUntil = 0;
      switch (this.phase) {
        case 'rinse':
          this.targets = [cup];
          this.lines = ['welcome','rinse'];
          break;
        case 'paste':
          this.targets = [tube];
          this.lines = ['needPaste'];
          break;
        case 'brush':
          this.targets = rows[+this.inner].filter(t => t.quadrant === this.quadrant);
          this.lines = this.inner ? ['surfaceInner'] : [quadrants[this.quadrant], 'surfaceOuter'];
          if (this.index === 2) this.lines.push('brushStart','disclose');
          break;
        case 'floss':
          this.targets = gaps;
          this.lines = ['floss'];
          break;
        case 'tongue':
          this.targets = friends;
          this.lines = ['tongue'];
          break;
        case 'spit':
          this.targets = [foam];
          this.lines = ['spitFoam'];
          break;
        case 'result':
          this.targets = [];
          this.lines = ['great','goodbye'];
          break;
      }
      this.work = this.targets.map(() => 0);
      this.emit('stage', this);
    }

    // Only the presenter knows when narration and confirmation have ended.
    advance() {
      if (this.pending && !this.finished) this.enter();
    }

    get instruction() {
      if (this.phase === 'brush') return this.inner ? ['surfaceInner'] : this.lines.slice(0,2);
      return this.lines.slice(-1);
    }

    get guide() {
      const first = this.work.findIndex(v => v < 1);
      const partial = this.work.findIndex(v => v > 0 && v < 1);
      return this.targets[partial < 0 ? first : partial];
    }

    nearest(point) {
      let best = -1, min = Infinity;
      this.targets.forEach((t,i) => {
        if (this.work[i] === 1) return;
        const d = distance(t, point);
        if (d < min) { min = d; best = i; }
      });
      return best;
    }

    press(point) {
      if (this.pending || this.finished || !isPoint(point)) return;
      this.last = point;
      if (this.phase === 'paste') {
        if (this.atTube(point)) {
          this.add(0, 1);
        } else if (this.age > 4 && ++this.missed % 3 === 0) {
          this.hint(this.returning ? 'pasteEmpty' : 'noPasteWarning');
        }
      }
      if (this.phase === 'rinse' && this.inMouth(point)) this.add(0, .12);
      if (this.phase === 'spit' && this.inMouth(point)) this.add(0, 1);
    }

    release() {
      this.last = null;
      this.contact = null;
      this.lock = null;
      this.flatStroke = 0;
      this.still = 0;
    }

    inMouth(p) {
      return Math.hypot((p.x-cup.x)/445,(p.y-cup.y)/191) <= 1;
    }

    atTube(p) {
      const dx = p.x - tube.x, dy = p.y - tube.y;
      return Math.abs(.906*dx+.423*dy) < 119 && Math.abs(.906*dy-.423*dx) < 212;
    }

    add(i, amount) {
      const before = this.work[i];
      if (before === 1 || amount <= 0) return;
      this.idle = 0;
      this.remindAt = rules.reminder;
      this.work[i] = clamp(before + amount);
      this.contact = this.targets[i];
      if (this.work[i] < 1) return;
      this.emit('clean', this.contact);
      if (this.work.every(v => v === 1)) {
        this.pending = true;
        this.release();
        const key = {rinse:'rinseDone', paste:'pasteReady', floss:'flossDone', tongue:'tongueDone'}[this.phase];
        this.emit('complete', key || (this.index === 5 ? 'halfway' : null));
      }
    }

    hint(key) {
      if (this.elapsed < this.hintAt || this.pending) return;
      if (this.emit('hint', key) !== false) {
        this.hintAt = this.elapsed + rules.hintInterval;
        if (key === 'circles' || key === 'sweep') {
          this.sweep = key === 'sweep';
          this.exampleUntil = this.age + 4;
        }
      }
    }

    tick(seconds, point) {
      if (this.pending || this.finished || !Number.isFinite(seconds) || seconds <= 0) return;
      const dt = Math.min(seconds, rules.maxFrame);
      this.elapsed += dt;
      this.age += dt;
      this.idle += dt;
      this.contact = null;
      if (this.idle > rules.assistAfter) this.assisted = true;
      if (this.idle >= this.remindAt) {
        this.remindAt = this.idle + rules.reminder * 1.6;
        if (this.phase === 'brush') this.hint(this.progress > .78 ? 'almostThere' : 'circles');
        else this.hint(this.instruction[0]);
      }
      if (!isPoint(point)) { this.release(); return; }
      if (!this.last || this.phase === 'spit') return;
      const dx = point.x - this.last.x, dy = point.y - this.last.y;
      this.last = point;
      if (this.phase === 'rinse') {
        if (this.inMouth(point)) this.add(0, dt / rules.waterSeconds);
        return;
      }
      const travel = Math.hypot(dx,dy);
      if (this.phase === 'paste') {
        if (this.atTube(point)) this.add(0,1);
        return;
      }
      // Touch samples can arrive less often than animation frames.
      if (travel === 0) {
        this.still = Math.min(this.still+dt, rules.maxFrame);
        return;
      }
      const sample = Math.min(rules.maxFrame, dt+this.still);
      this.still = 0;
      if (travel > 230) return;
      const i = this.nearest(point);
      if (i < 0) return;
      const target = this.targets[i];
      const active = Math.min(sample, travel / rules.minSpeed);
      const reach = this.assisted ? 1.35 : 1;
      if (this.phase === 'floss') {
        if (this.idle > 6 && this.inMouth(point)) this.hint('tryAgain');
        // Keep the thread in one gap while a finger slides towards the gum.
        const near = t => Math.abs(point.x - t.x) < 58 * reach && Math.abs(point.y - t.y) < 100;
        if (this.lock == null || !near(gaps[this.lock]) || this.work[this.lock] === 1) {
          this.lock = near(target) ? i : null;
        }
        if (this.lock != null) this.add(this.lock, Math.min(36, Math.abs(dy)) / rules.flossTravel);
      } else if (this.phase === 'tongue') {
        if (distance(point,target) < 77 * reach) this.add(i, active / rules.tongueSeconds);
      } else {
        // Keep a small circle on a clean tooth from erasing its neighbour.
        if (this.targets.some((t,j)=>this.work[j]===1 && Math.abs(point.x-t.x)<34)) return;
        const offset = (point.y - target.y) * (target.upper ? -1 : 1);
        this.onGums = offset > 60 && offset < 110 ? this.onGums + active : 0;
        if (this.onGums > 1.2) this.hint('gums');
        if (Math.abs(point.x-target.x) > 61*reach || Math.abs(offset) > 77*reach) return;
        this.activeTime += active;
        // A brief horizontal part of a circle is normal. Slow only sustained scrubbing.
        const horizontal = Math.abs(dx) > 2.4*Math.abs(dy);
        this.flatStroke = Math.max(0, Math.min(1,this.flatStroke+(horizontal ? active : -active*2)));
        this.add(i, active * (this.flatStroke > .65 ? .78 : 1) / rules.toothSeconds);
        this.horizontal = Math.max(0, this.horizontal + (horizontal ? active : -active*2));
        if (this.horizontal > 1.5) {
          this.hint(this.inner ? 'sweep' : 'circles');
          this.horizontal = 0;
        } else if (!this.encouraged && this.progress > .6 && this.progress < .76 && this.flatStroke < .65) {
          this.encouraged = true;
          this.hint(['praise','sweep','keepGoing','almost','praise','sweep','keepGoing','almostThere'][this.index-2]);
        }
      }
    }
  }

  return {Round, steps, rows, rules, gaps, friends, tube, cup, foam};
})();
if (typeof module !== 'undefined') module.exports = JuliaGame;
