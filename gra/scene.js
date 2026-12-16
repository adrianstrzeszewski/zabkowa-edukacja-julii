'use strict';

const Scene = (() => {
  const {put, oval, path, paint, repeats, use} = Art;
  const {rows} = JuliaGame;
  const svg = document.getElementById('scene');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = '#542339', mint = 'url(#mint)', berry = 'url(#berry)', white = 'url(#white)';
  const shift = (x,y) => `translate(${x} ${y})`;
  // Julia ma na okładce parę wyraźnych jedynek. Te same dwa zęby są wyższe także w buzi,
  // dzięki czemu uśmiech w grze należy do tej samej wiewiórki. Pozycje zębów się nie zmieniają.
  const front = t => t.upper && t.edge === 0;
  const toothScale = (t, direction=1) =>
    `scale(${front(t) ? .9 : .84} ${(1.06 - t.edge * .07) * (front(t) ? 1.2 : 1) * direction})`;
  let tool, hint, targets, water, cursor, progress, previous, foam;

  // Kamera to viewBox sceny. Przeglądarka sama przelicza dotyk na współrzędne gry,
  // więc oddalenie i najazd nie zmieniają tego, gdzie dziecko trafia w zęby.
  // Na początku każdego etapu z paska widać całą Julię, gdy mówi, co robimy,
  // potem kamera najeżdża na buzię, żeby zęby były duże pod palec.
  const CLOSE = [75, 0, 950, 700];
  const WIDE = (() => { const s = .62, w = 950/s, h = 700/s; return [550-w/2, 730-h, w, h]; })();
  // Przy powitaniu Julia przedstawia się dłużej, przy kolejnych etapach wystarczy chwila.
  const WELCOME_HOLD = 3.5, INTRO_HOLD = 2.2, INTRO_ZOOM = .8;
  const camera = {round: null, marker: -1, active: false, zoomAt: 0, view: ''};
  const ease = t => t*t*(3-2*t);
  function aim(round, point) {
    let wide = 0;
    if (camera.active) {
      // Dotyk w trakcie przedstawienia od razu rusza najazd — dziecko nie czeka.
      if (point && round.age < camera.zoomAt) camera.zoomAt = round.age;
      const t = (round.age - camera.zoomAt) / INTRO_ZOOM;
      wide = t <= 0 ? 1 : reduced.matches ? 0 : 1 - ease(Math.min(1, t));
      if (t >= 1) camera.active = false;
    }
    const view = CLOSE.map((c,i) => +(c + (WIDE[i]-c)*wide).toFixed(1)).join(' ');
    if (view !== camera.view) svg.setAttribute('viewBox', camera.view = view);
  }
  const mouth = 'M550 268 C502 298 414 284 350 284 C247 284 172 293 172 370 C172 562 295 612 550 612 C805 612 928 562 928 370 C928 293 853 284 750 284 C686 284 598 298 550 268Z';
  // Zbliżenie na tę samą Julię co na ekranie tytułowym. Rysy (oczy, nos, piegi)
  // powiększam jednakowo w obu osiach i w tym samym rozstawie co na okładce,
  // dlatego FEATURE skaluje wszystkie naraz. Rozciągać wolno tylko sierść i pyszczek,
  // bo to plamy bez rozpoznawalnego kształtu — przy oczach widać każde spłaszczenie.
  const FEATURE = 2.26, EYE_Y = 143, EYE_X = 79 * FEATURE;
  // Głowa sięga poza kadr zbliżenia. Zwężam ją tylko w poziomie, żeby po oddaleniu
  // kamery miała okrągły kształt z okładki, a nie lisi. Rysy twarzy zostają bez zmian.
  const HEAD_WIDTH = .88;
  const face = `
    ${use('ear',185,-95,3,-7)}
    <g transform="translate(1100) scale(-1 1)">${use('ear',185,-95,3,-7)}</g>
    <g transform="translate(550 0) scale(${HEAD_WIDTH} 1) translate(-550 0)">
      ${path('M-34 235Q-26 -205 550 -205Q1126 -205 1134 235L1222 218Q1220 284 1174 319L1260 322Q1225 493 1051 556L1100 572Q957 708 550 708Q143 708 0 572L49 556Q-125 493 -160 322L-74 319Q-120 284 -122 218Z','url(#fur)','#9c391e',20)}
    </g>
    ${path('M235 -84Q355 -176 536 -171Q734 -174 868 -79Q522 -158 235 -84','#ffca55')}
    ${use('tuft',522,-150,2.8)}
    <g transform="translate(550 0) scale(${HEAD_WIDTH} 1) translate(-550 0)">
      ${path('M550 212C363 140 270 363 -31 314L21 362L-108 351Q-56 493 114 543L64 575Q220 690 550 690Q880 690 1036 575L986 543Q1156 493 1208 351L1079 362L1131 314C830 363 737 140 550 212','url(#cream)')}
    </g>
    ${use('flower',180,28,2.45,-16)}
    ${use('eyeLeft',550-EYE_X,EYE_Y,FEATURE) + use('eyeRight',550+EYE_X,EYE_Y,FEATURE)}
    ${use('freckles',158,228,2.4)+use('freckles',942,228,2.4)}
    ${path('M550 243V268 M151 372Q158 352 179 351 M949 372Q942 352 921 351','none',dark,14)}
    ${use('nose',550,214,FEATURE)}
    ${path(mouth,'url(#inside)',dark,20)}
  `;

  function definitions() {
    return `<defs>
      ${paint('inside',['#57203c','#361333','#99314f'],'sun')}
      ${paint('enamel',['#ffffff','#fffef7','#c7f1fc'],'sun')}
      ${paint('gum',['#bc3156','#fb7084','#ffa79d'])}
      ${paint('tongue',['#ff8293','#ff627a','#e13863'])}
      ${paint('smudge',['#e291ff','#ab4ee5','#7433ae'],'sun')}
      ${paint('aqua',['#b7fff8','#39dafe','#0796ed'])}
      <clipPath id="openMouth">${path(mouth,'white')}</clipPath>
      <clipPath id="beaker">${path('M-97 -111H97L74 104Q0 130 -74 104Z','white')}</clipPath>
      <g id="toothBrush">
        ${path('M22 18Q71 22 109 58L231 136Q253 150 232 176Q219 188 197 177L83 79Q57 54 18 55L-34 51Q-59 35 -37 18Z',mint,'#0e4767',6)}
        ${path('M108 68L225 150','none','#acfff7',8)}
        ${path('M112 98L131 83M130 112L149 96M149 127L167 110','none','#0f91ba',8)}
        ${path('M-39 17L-41 -19L-32 -28L-20 -21L-9 -27L7 -17L22 -26L37 -20L36 18Z',white,'#136887',4)}
        ${path('M-27 13V-13M-10 13V-16M7 13V-10M24 13V-12','none','#5ed4d6',7)}
        ${path('M-32 31H27','none','#b3fff6',6)}
      </g>
      <g id="flosser">
        ${path('M-50 -43L46 43','none',dark,12)}
        ${path('M-50 -43L46 43','none','#ffffff',7)}
        ${path('M-50 -43Q21 -110 79 -38L202 45Q222 59 210 72Q197 94 174 72L70 -19Q60 22 46 43','none','#17446a',26)}
        ${path('M-50 -43Q21 -110 79 -38L202 45Q222 59 210 72Q197 94 174 72L70 -19Q60 22 46 43','none','#41e6da',16)}
      </g>
      <g id="hand">
        ${path('M2 62L-29 31Q-38 12 -22 14L-9 24V-13Q-9 -29 8 -21L12 8Q18 0 29 9Q41 6 46 16Q74 12 50 62Z','#fffdf0','#283657',5)}
        ${path('M12 8L13 18M29 9L29 21M46 16L45 26','none','#283657',4)}
      </g>
      <g id="drop">${path('M0 -25Q-39 14 0 24Q39 14 0 -25','url(#aqua)','#145e86',3)+oval(-6,7,5,6,'white')}</g>
    </defs>`;
  }

  function tooth(t, active, muted, inner) {
    const edge = t.edge === 2 ? 'Q37 42 0 60 Q-37 42 -37 23' :
      t.edge >= 3 ? 'Q39 58 16 53 Q0 46 -16 53 Q-39 58 -37 23' : 'Q39 57 18 57H-18Q-39 57 -37 23';
    const d = 'M-37 23Q-44 -52 -20 -53 Q0 -61 20 -53 Q44 -52 37 23'+edge;
    const ridge = inner ? path('M-33 20Q-6 28 0 6Q6 28 33 20Q0 54 -33 20','#a6d8ed')
      + path('M-22 8Q-4 12 0 -14Q4 12 22 8','none','#c0e8ed',5) : '';
    return `<g transform="${shift(t.x,t.y)} ${toothScale(t,t.upper?1:-1)}">
      ${path(d,muted?'#eaf4f7':'url(#enamel)',active?'#ffcd32':'#733852',active?6:3)}
      ${path('M-24 -7Q-24 -39 -12 -40','none','#ffffffc9',9)}
      ${ridge}
    </g>`;
  }

  function stain(i) {
    return `<g class="spot">
      ${path('M-29 -14Q-39 -35 -17 -31Q-5 -44 8 -30C27 -38 40 -17 25 -4Q39 14 19 24Q13 42 -4 30Q-27 36 -23 14Q-42 2 -29 -14','url(#smudge)','#6f339a',3)}
      ${oval(-14,-17,8,6,'#ebb5ff')+oval(14,8,6,6,'#9743c4')}
    </g>
    ${oval(i%2?-23:19,40,7,6,'#8e45c1')}
    ${oval(i%2?17:-17,-41,6,5,'#aa4fd1')}`;
  }

  function critter(i) {
    const c = ['#7ce86c','#96a1ff','#ffdb43','#52e2e4'][i%4];
    return `<g class="critter">
      ${path('M-18 -14Q-13 -32 -28 -38M18 -14Q13 -32 28 -38 M-16 17L-24 34M0 16V35M16 17L24 34','none',dark,6)}
      ${oval(-28,-38,7,7,c)+oval(28,-38,7,7,c)}
      ${path('M-35 3Q-34 -33 0 -27Q34 -33 35 3Q41 31 0 28Q-41 31 -35 3',c,dark,4)}
      ${[-13,13].map(x=>oval(x,-5,12,14,'white')+oval(x+2,-4,7,9,dark)+oval(x,-8,3,3,'white')).join('')}
      ${path('M-8 12Q0 22 8 12','none',dark,4)}
      ${oval(-24,10,5,4,'#ff8368')+oval(24,10,5,4,'#ff8368')}
    </g>`;
  }

  function smile(round) {
    const brushing = round.phase === 'brush';
    const inner = round.inner;
    const tongue = round.phase === 'tongue';
    const raised = path('M254 476C235 305 477 362 550 372C623 362 865 305 846 476Q832 650 550 641Q268 650 254 476','url(#tongue)','#9f294f',9)
      + path('M550 380Q528 439 550 540Q572 439 550 380','#e0446b')
      + path('M290 459Q298 405 366 394','none','#ffa0a6',15);
    const small = path('M270 540Q332 371 550 450Q768 371 830 540V630H270Z','url(#tongue)');
    const gums = path('M160 240H940V376Q550 298 160 376Z','url(#gum)') +
      path('M160 456Q550 642 940 456V630H160Z','#ef6887');
    const teeth = rows[+inner].map(t=>tooth(t,t.quadrant===round.quadrant,brushing && t.quadrant!==round.quadrant,inner)).join('');
    const tip = inner ? path('M350 439Q448 414 550 437Q652 414 750 439Q658 462 550 453Q442 462 350 439','#ff8198','#b83a67',4) : '';
    return `<g clip-path="url(#openMouth)">
      ${small + gums}<g class="arches">${teeth + tip}</g>
      ${round.phase==='paste'?path(mouth,'#31133999'):''}
      <g id="wave">${path('M60 10Q230 -23 379 7T711 5T1070 3V366H60Z','#4cdef4d9')}</g>
      </g>
      ${tongue?raised:''}
      ${round.targets.map((t,i)=>{
        const dirt = brushing ? stain(i) : tongue ? critter(i) :
          round.phase==='floss' ? path('M0 -30Q23 -5 0 31Q-23 -5 0 -30','url(#smudge)','#602883',3) : '';
        const reward = brushing ? path('M-21 -10V-4 M21 -10V-4 M-10 5Q0 17 10 5','none','#245473',5)+use('spark',18,-31,.8) : '';
        const transform = shift(t.x,t.y) + (brushing ? ' '+toothScale(t) : '');
        return `<g transform="${transform}"><g class="dirt">${dirt}</g><g class="reward" visibility="hidden">${reward}</g></g>`;
      }).join('')}
    `;
  }

  function pasteTube() {
    return `<g transform="translate(699 407) rotate(25)">
      ${path('M-53 93H53V148H-53Z',white,'#14586e',8)}
      ${path('M-34 145H34V174H-34Z',mint,'#14586e',6)}
      ${path('M-98 -158H98L81 87Q81 116 42 120H-42Q-81 116 -81 87Z',mint,'#10466d',9)}
      ${path('M-94 -107Q19 -38 94 -99L83 48Q9 102 -84 32Z','#fffce5')}
      ${path('M-96 -132H96','none','#158894',9)}
      ${use('flower',0,-2,1.1)}
      ${path('M-67 -102L-59 69','none','#ffffff80',12)}
    </g>`;
  }

  function glass() {
    return `<g transform="translate(550 432)">
      ${path('M79 -52Q160 -100 154 -17Q149 58 72 56','none','#c6f6ff',30)}
      ${path('M-97 -111H97L74 104Q0 130 -74 104Z','#e7ffffec','#19547b',8)}
      <g clip-path="url(#beaker)"><g id="fill">
        ${path('M-105 0Q-48 -17 0 0T105 0V212H-105Z','url(#aqua)')}
        ${use('bubble',-29,36,.25)+use('bubble',30,98,.37)+use('bubble',8,67,.14)}
      </g></g>
      ${path('M-68 -72L-53 64','none','#ffffffbc',13)+use('drop',0,-2,1.9)}
    </g>`;
  }

  function suds() {
    return path('M-108 30C-154 25 -149 -40 -104 -36Q-82 -88 -35 -60C-11 -107 56 -93 61 -51Q103 -64 115 -26C166 -15 143 49 103 41Q76 73 38 53Q-9 85 -45 54Q-97 70 -108 30Z',white,'#346884',8)
      + use('bubble',-81,-15,.64)+use('bubble',27,-43,.52)+use('bubble',91,4,.4);
  }

  const drainY = 545;
  // Przy wypluwaniu kamera się cofa, więc dziecko widzi całą Julię: uszy, czub i kwiatek.
  // Skalę liczę wokół środka buzi, dlatego piana zostaje tam, gdzie gra sprawdza dotknięcie.
  const SPIT = .44;
  function basin() {
    return `<g transform="${shift(JuliaGame.foam.x,drainY-6)}">
      ${path('M-264 0Q-245 99 -115 99H115Q245 99 264 0Z',white,'#185472',9)}
      ${oval(0,0,268,48,'#185472')+oval(0,0,260,41,'white')+oval(0,0,222,29,'#bfd6df')}
      ${oval(0,6,40,13,'#fff')+oval(0,6,31,9,'#36516b')}
    </g><g id="spitFoam">${suds()}</g>`;
  }

  function trail(round) {
    const icons = [use('drop',30,30,.9),use('flower',30,30,.5),
      ...[0,1,2,3].map(q=>repeats(4,j=>oval([42,18,18,42][j],[18,18,42,42][j],10,10,q===j?'#b54631':'#7ebccb'))),
      path('M11 45L33 13L50 43ZM33 13L49 11','none','#3664ad',5),
      path('M12 17Q30 11 48 17V33C48 57 12 57 12 33Z',berry,'#9b244c',3),
      `<g transform="translate(30 24) scale(.14)">${suds()}</g>`+
        path('M11 37H49Q46 51 30 51Q14 51 11 37Z',white,'#185472',3)];
    put('trail',icons.map((icon,i)=>`<svg viewBox="0 0 60 60" aria-hidden="true" class="${i<round.marker?'done':i===round.marker?'now':'later'}">
      ${i<round.marker ? path('M12 29L25 43L48 17','none','#11475b',9):icon}
      ${i===round.marker?'<circle id="progress" cx="30" cy="30" r="28" fill="none" stroke="#fd7932" stroke-width="5" pathLength="1" stroke-dasharray="0 1" transform="rotate(-90 30 30)"/>':''}
    </svg>`).join(''));
    progress = document.getElementById('progress');
  }

  function stage(round) {
    const {phase} = round;
    const brush = phase==='brush' || phase==='tongue';
    const floss = phase==='floss';
    const tap = phase==='rinse' || phase==='spit';
    const gesture = brush ? 'M-25 -8A27 27 0 1 1 -18 20M-21 7L-18 20L-5 17' :
      floss ? 'M0 -43V43M-15 -28L0 -43L15 -28M-15 28L0 43L15 28' : '';
    const guide = gesture ? path(gesture,'none','#0e354e',12)+path(gesture,'none','#fff862',6)
      : `<circle r="39" fill="#ffffcd66" stroke="#104562" stroke-width="10"/><circle r="39" fill="none" stroke="#fff969" stroke-width="5"/>`;
    const brushIcon = `<g transform="scale(${round.inner?-1:1} 1)">${use('toothBrush')}</g>`;
    const julia = face + smile(round);
    put('scene', `${definitions()}
      ${phase==='spit' ? `<g transform="${shift(550-550*SPIT, JuliaGame.foam.y-3-440*SPIT)} scale(${SPIT})">${julia}</g>${basin()}` : julia}
      ${phase==='paste'?pasteTube():phase==='rinse'?glass():''}
      <g id="hint">${guide}</g>
      <g id="sweepArrow">${path('M0 -39V37M-18 17L0 37L18 17','none','#0e354e',12)}
        ${path('M0 -39V37M-18 17L0 37L18 17','none','#fff862',6)}</g>
      <g id="foam">${repeats(8,i=>use('bubble',0,0,.12+i*.026))}</g>
      <g id="tool">
        ${floss?use('flosser'):tap?use('hand'):brushIcon}
        ${phase==='paste' ? `<g id="pasteDrop">${path('M-34 -25Q-25 -53 -2 -47Q20 -43 25 -63Q51 -19 -34 -25',berry,dark,3)}</g>` : ''}
      </g>
      <g id="cursor">${use('hand',13,32,.78)}</g>
      <g id="effects"></g>`);
    const gaze = round.targets[Math.floor(round.targets.length/2)];
    // Źrenice wodzą za czyszczonym miejscem: przesunięcie podaję w jednostkach oka,
    // więc dzielnik odpowiada skali rysów twarzy.
    const look = Math.round((gaze.x-550)/29);
    svg.setAttribute('style','--look-x:'+look+'px;--look-y:6px');
    trail(round);
    targets = Array.from(svg.querySelectorAll('.dirt'));
    water = document.getElementById('fill');
    hint = document.getElementById('hint');
    tool = document.getElementById('tool');
    cursor = document.getElementById('cursor');
    foam = document.getElementById('foam');
    previous = [];
    // Nowa runda albo nowy etap z paska: zaczynamy od całej Julii. Przy wypluwaniu
    // Julia jest już pokazana w całości, a zmiana strony zęba nie jest nowym etapem.
    const fresh = camera.round !== round || camera.marker !== round.marker;
    camera.round = round;
    camera.marker = round.marker;
    camera.active = fresh && phase !== 'spit';
    camera.zoomAt = round.age + (round.index === 0 ? WELCOME_HOLD : INTRO_HOLD);
    frame(round,null);
  }

  function show(node, visible) {
    node.setAttribute('visibility',visible?'visible':'hidden');
  }

  function frame(round, point, transition=0) {
    aim(round, point);
    const {phase, guide, pending, sweep} = round;
    const time = reduced.matches ? 0 : round.age;
    const wave = document.getElementById('wave');
    const p = round.progress;
    progress.setAttribute('stroke-dasharray',`${phase==='brush'?(Number(round.inner)+p)/2:p} 1`);
    show(wave,phase==='rinse' && p>0 && !pending);
    if (phase==='rinse') {
      water.setAttribute('transform',shift(0,-78+198*p));
      wave.setAttribute('transform',shift(-20+15*Math.sin(5*time),595-210*p));
    }
    round.work.forEach((v,i)=>{
      if (previous[i]===v) return;
      previous[i] = v;
      const node = targets[i];
      show(node,v<1);
      show(node.nextElementSibling,v===1);
      node.setAttribute('transform',`scale(${1-.68*v})`);
    });
    const paste = phase==='paste', tap = phase==='rinse' || phase==='spit', floss = phase==='floss';
    if (phase==='spit') {
      const cloud = document.getElementById('spitFoam');
      const {x,y} = JuliaGame.foam;
      const t = reduced.matches && pending ? 1 : Math.min(1,transition*1.5);
      show(cloud,t<1);
      cloud.setAttribute('transform',shift(x,y+(drainY-y)*t*t)+' scale('+(1-.85*t*t)+')');
    }
    if (paste) show(document.getElementById('pasteDrop'),pending);
    const demo = !point || (round.idle > 1.6 && round.still >= .08);
    const example = demo || round.idle > 1.6 || round.age < round.exampleUntil;
    const sweepArrow = document.getElementById('sweepArrow');
    const bubbles = !!round.contact && phase==='brush' && !pending;
    if (round.still===0 || round.still>.07 || pending) show(foam,bubbles);
    if (bubbles) {
      const {x,y} = round.contact;
      Array.from(foam.children).forEach((bubble,i)=>{
        const a = i * Math.PI / 4 + time;
        const r = 43+9*Math.sin(time*5+i);
        bubble.setAttribute('transform',shift(x+r*Math.cos(a),y+r*Math.sin(a))+' scale('+(.13+i*.026)+')');
      });
    }
    show(tool, !pending || paste);
    show(hint, !pending && example && !sweep);
    show(sweepArrow, !pending && example && sweep);
    show(cursor, !pending && demo && !tap);
    if (pending) {
      if (paste) tool.setAttribute('transform',shift(629,610));
      return;
    }
    let {x,y} = guide;
    if (paste) { x-=51; y+=118; }
    hint.setAttribute('transform',shift(x,y));
    if (sweep) sweepArrow.setAttribute('transform',shift(x,y)+(guide.upper?'':' rotate(180)'));
    if (demo) {
      if (floss) y+= 43*Math.sin(time*4);
      else if (paste) { x-=105-86*Math.sin(time*2); y+=47; }
      else if (tap) y+=12*Math.sin(time*3);
      else if (sweep) y+= (guide.upper?1:-1)*((time%1)*80-40);
      else { x+=26*Math.cos(time*4); y+=26*Math.sin(time*4); }
    } else {
      x=point.x; y=point.y;
      if (floss && round.lock!=null) x=round.targets[round.lock].x;
    }
    tool.setAttribute('transform',shift(x,y));
    cursor.setAttribute('transform',shift(x,y));
    tool.setAttribute('opacity',demo && !tap && !paste ? '.76':'1');
  }

  function burst(t) {
    if (reduced.matches) return;
    const root = document.getElementById('effects');
    const node = document.createElementNS('http://www.w3.org/2000/svg','g');
    node.setAttribute('transform',shift(t.x,t.y));
    node.innerHTML = repeats(8,i=>use(i%2?'spark':'bubble',68*Math.cos(i*.785),65*Math.sin(i*.785),
      i%2?.87:.24));
    root.appendChild(node);
    const fx = node.animate([
      {transform:shiftCss(t.x,t.y)+' scale(.25)',opacity:1},
      {transform:shiftCss(t.x,t.y-34)+' scale(1.3)',opacity:0}
    ],{duration:570,easing:'ease-out'});
    fx.onfinish=()=>node.remove();
  }
  function shiftCss(x,y) { return `translate(${x}px, ${y}px)`; }

  function prize(id) {
    put('sticker',`${oval(150,133,117,117,'#fffbe6')+oval(150,133,106,106,'url(#mint)')}
      <g transform="translate(150 145) scale(1.47)">${Art.badge(id)}</g>
      ${use('starIcon',6,10,1.08,-8)+use('starIcon',234,22,.95,9)+use('spark',35,187,1.3)+use('spark',262,175,1.3)}`);
  }

  return {stage,frame,burst,prize};
})();
