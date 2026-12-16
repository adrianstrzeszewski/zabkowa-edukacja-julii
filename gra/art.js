'use strict';

const Art = (() => {
  const put = (id, html) => { document.getElementById(id).innerHTML = html; };
  const repeats = (n, make) => Array.from({length:n}, (_,i) => make(i)).join('');
  const use = (id,x=0,y=0,s=1,r=0) => `<use href="#${id}" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"/>`;
  const path = (d,fill,stroke='none',width=0) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const oval = (cx,cy,rx,ry,fill) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
  function paint(id, colors, direction='down') {
    const tag = direction === 'sun' ? 'radialGradient' : 'linearGradient';
    const attrs = {down:'x2="0" y2="1"',side:'',sun:'cx=".4" cy=".2" r=".8"',slant:'x2=".6" y2="1"'};
    return `<${tag} id="${id}" ${attrs[direction]}>${colors.map((c,i) =>
      `<stop stop-color="${c}" offset="${i/(colors.length-1)}"/>`).join('')}</${tag}>`;
  }
  const yellow = 'url(#gold)', red = 'url(#berry)', teal = 'url(#mint)';
  const fur = 'url(#fur)', cream = 'url(#cream)', ink = '#592534';
  function symbols() {
    // Jedno oko rysuję raz. Okładka składa z dwóch kopii parę w swoim rozstawie,
    // a zbliżenie buzi ustawia je szerzej — obie sceny pokazują te same oczy.
    const eye = s => `
          <g class="blink">
          ${oval(0,1,42,52,'#a44223')+oval(0,4,41,50,'#fffefa')}
          ${path(s===-1?'M-41 -11 Q-51 -12 -56 -24 M-38 -23 Q-46 -25 -48 -37':'M41 -11 Q51 -12 56 -24 M38 -23 Q46 -25 48 -37','none',ink,6)}
          <g class="gaze">
          ${oval(-s*4,2,34,45,'#301932')+oval(-s*4,4,30,40,'url(#eye)')+oval(-s*4,-2,26,34,'#26172b')}
          ${oval(-s*4-10,-18,12,14,'white')+oval(-s*4+10,9,6.5,7,'white')+oval(-s*4-6,32,8,3,'#ffb456')}
          </g></g>
          ${path('M-21 -69 Q-6 -86 13 -75','none','#9e361c',9)}`;
    put('symbols',`<defs>
      ${paint('gold',['#fff797','#ffda32','#ff9820'])}
      ${paint('berry',['#ff92ab','#ff5477','#dc2458'])}
      ${paint('mint',['#95fff4','#25dfd0','#009fae'],'slant')}
      ${paint('fur',['#ffbd42','#ff8d21','#e95015'],'sun')}
      ${paint('cream',['#fffce2','#ffedb3','#ffc776'])}
      ${paint('noseColor',['#a14542','#602737','#401d30'],'sun')}
      ${paint('eye',['#311832','#5c292d','#bf5d28'])}
      ${paint('tail',['#ffc332','#ff8019','#db3b16'],'slant')}
      ${paint('white',['#ffffff','#fffef4','#b9eff7'])}
      ${paint('pinkEar',['#f17a68','#ffb085'])}
      <radialGradient id="glass" cx=".5" cy=".5" r=".5">
        <stop stop-color="white" stop-opacity=".04"/><stop offset=".76" stop-color="#b3fffd" stop-opacity=".23"/>
        <stop offset=".91" stop-color="#89eaff" stop-opacity=".56"/><stop offset="1" stop-color="white" stop-opacity=".97"/>
      </radialGradient>
      <g id="spark">${path('M0 -24 Q3 -3 19 0 Q3 3 0 24 Q-3 3 -19 0 Q-3 -3 0 -24','#fffde8')}</g>
      <g id="bubble">
        <circle r="50" fill="url(#glass)" stroke="#d1ffff" stroke-width="1.6"/>
        ${path('M-39 -10 Q-34 -33 -11 -38','none','white',7)}
        ${oval(3,-40,5,3,'#fff')}
        ${path('M-29 31 Q1 57 34 21 Q20 50 -11 43Z','#ffdeeb')}
        ${oval(35,12,4,5,'#fff')}
      </g>
      <g id="daisy">
        ${repeats(8,i=>`<ellipse rx="9" ry="15" cy="-13" fill="url(#white)" transform="rotate(${i*45})"/>`)}
        ${oval(0,0,12,12,yellow)}
      </g>
      <g id="flower">
        ${repeats(5,i=>`<g transform="rotate(${72*i})">
        ${path('M0 5C-40 -9 -27 -50 0 -44C27 -50 40 -9 0 5',red,'#b53447',3)}
        ${path('M-13 -32 Q-9 -39 -1 -37','none','#ffb6bc',5)}</g>`)}
        ${oval(0,1,18,18,'#b94b27') + oval(0,-1,16,16,yellow) + oval(-5,-7,6,4,'#fffbb0')}
      </g>
      <g id="playIcon">${path('M9 10Q9 0 19 5L49 24Q56 30 49 36L19 55Q9 60 9 50Z','currentColor')}</g>
      <g id="starIcon">${path('M29 5 Q32 1 36 11L41 20L53 22Q61 24 54 31L46 39L48 51Q49 59 41 55L30 49L18 55Q11 59 12 50L14 38L5 29Q0 22 9 21L21 19Z',yellow,'#a7521d',3)}
        ${path('M17 28L24 27L29 17','none','#fff9cd',4)}</g>
      <g id="soundIcon">${path('M8 21H16L29 10Q34 7 34 13V47Q34 53 29 50L16 39H8Q4 39 4 35V25Q4 21 8 21','currentColor')}
        ${path('M42 22Q48 30 42 38M49 15Q61 30 49 45','none','currentColor',5)}</g>
      <g id="muteIcon">${path('M8 21H16L29 10Q34 7 34 13V47Q34 53 29 50L16 39H8Q4 39 4 35V25Q4 21 8 21','currentColor')}
        ${path('M42 24L54 36M54 24L42 36','none','#d72b50',6)}</g>
      <g id="pauseIcon">${path('M19 13V47M41 13V47','none','currentColor',13)}</g>
      <g id="closeIcon">${path('M14 14L46 46M46 14L14 46','none','currentColor',9)}</g>
      <g id="homeIcon">${path('M3 29L27 6Q30 3 33 6L57 29Q60 34 51 34V51Q51 56 46 56H37V40H23V56H14Q9 56 9 51V34Q0 34 3 29','currentColor')}</g>
      <g id="againIcon">${path('M47 22A19 19 0 1 0 47 40','none','currentColor',8)}
      ${path('M51 7L52 26L33 23','currentColor','currentColor',6)}</g>
      <g id="repeatIcon">${path('M6 22H16L29 11V49L16 38H6Z','currentColor','currentColor',4)}
      ${path('M38 23Q44 30 38 37 M45 16 Q58 30 45 44','none','currentColor',5)}</g>
      <g id="eyeLeft">${eye(-1)}</g>
      <g id="eyeRight">${eye(1)}</g>
      <g id="eyePair">${[-1,1].map(s=>`<g transform="translate(${s*79} 0)">${eye(s)}</g>`).join('')}</g>
      <g id="nose">
        ${path('M-33 -5 C-35 -31 35 -31 33 -5Q31 12 8 20Q0 23 -8 20Q-31 12 -33 -5','url(#noseColor)','#572632',3)}
        ${oval(-10,-12,11,5,'#f28a78')}
      </g>
      <g id="ear">
        ${path('M-22 60 Q-81 17 -54 -76 L-42 -61 Q-40 -91 -25 -103 Q-22 -80 -4 -68 C34 -43 65 6 46 51Z',fur,'#a4381b',6)}
        ${path('M-21 39 Q-57 -10 -30 -54Q30 -23 22 32Z','url(#pinkEar)','#c84c2a',6)}
        ${path('M-54 -9 Q-60 -34 -53 -52','none','#ffcf59',6)}
      </g>
      <g id="freckles">${oval(0,0,38,19,'#ff9671')+oval(-15,-1,5,4,'#ffdbab')+oval(0,7,5,4,'#ffdbab')+oval(11,-5,4,4,'#ffdbab')}</g>
      <g id="tuft">
        ${path('M-61 16Q-48 -20 -84 -35Q-49 -43 -21 -24Q-13 -50 18 -59Q4 -36 14 -21Q37 -43 70 -28Q42 -20 40 14',fur,'#ae4219',6)}
        ${path('M-34 -16 Q-22 -7 -28 7 Q-36 -14 -60 -29 Q-43 -27 -34 -16 M-10 -4Q-9 -34 4 -39Q-2 -28 -1 -9','#ffcb50')}
      </g>
      </defs>`);
  }

  function woodland() {
    // Layered silhouettes leave a sunlit clearing around the character.
    let seed = 115;
    function random() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    const leaves = (x,y,color) => `<g transform="translate(${x} ${y})" fill="${color}">
      ${repeats(9,i=>`<ellipse transform="rotate(${(i-4)*19})" cy="-74" rx="${16+random()*19}" ry="${50+random()*52}"/>`)}</g>`;
    const edge = `
      ${path('M0 0H182C99 197 167 215 322 91C298 176 227 215 161 256Q132 405 222 641L0 728Z','url(#bark)')}
      ${path('M102 32Q64 405 145 552L182 607Q60 561 49 220Z M46 47Q-25 278 38 504Q14 236 77 19','#1a5861')}
      ${path('M162 292Q158 485 220 640L156 545Q119 412 162 292 M85 424Q96 538 167 598Q97 566 85 424','#49936f')}
      ${repeats(8,i=>oval(i*77,10+95*Math.cos(.41*i),126,112+random()*70,'url(#canopy)'))}
      ${repeats(7,i=>leaves(i*81,-12+83*Math.cos(i*.51),'#097776'))}
      ${repeats(15,i=>`<g transform="translate(${40+i*39} ${213-130*Math.sin(i/9)+random()*35}) rotate(${i*54})">${path('M0 0 Q-22 27 1 56 Q23 28 0 0','#a2e445')}</g>`)}
      ${leaves(60,710,'#0b8274') + leaves(146,707,'#26ab78')+leaves(0,639,'#0b686b')}
    `;
    const fg = `${leaves(244,964,'#167f63')+leaves(97,932,'#065c61')+leaves(65,881,'#239764')}
      ${use('shroom',143,850,1.05,9)+use('shroom',66,876,.68,-14)}
      ${repeats(6,i=>use('daisy',172+random()*190,800+random()*109,.4+random()*.48,i*37))}
      ${leaves(-12,938,'#064c57') + leaves(205,1028,'#0b6460')}
    `;
    put('forest',`<defs>
      ${paint('sky',['#16bad2','#7ceadf','#fffab5','#ffe485'])}
      ${paint('bark',['#123e58','#205966','#337566'],'side')}
      ${paint('canopy',['#197e71','#3eb974','#8bdc56'])}
      ${paint('meadow',['#e8fb71','#96da49','#21a668'])}
      ${paint('pond',['#89e9c2','#36cbc3','#1cabae'])}
      <radialGradient id="glow"><stop stop-color="#fffad5" stop-opacity=".84"/><stop offset="1" stop-color="#dbffc4" stop-opacity="0"/></radialGradient>
      <g id="shroom">
        ${path('M-18 0Q-28 -12 -10 -48H16Q29 -10 17 0Z',cream)}
        ${path('M-52 -38C-63 -56 -19 -101 0 -97C26 -96 67 -52 51 -38Q0 -17 -52 -38','url(#berry)')}
        ${oval(-21,-63,10,9,'#ffefcc')+oval(17,-75,8,7,'#ffefcc')+oval(28,-49,7,6,'#ffefcc')}
      </g>
    </defs>
    <rect width="1440" height="900" fill="url(#sky)"/>
    ${oval(789,413,730,480,'url(#glow)')}
    ${path('M650 0L260 581H449L708 0M758 0L593 537H681L779 0M810 0L903 552H1105L889 0','#ffffff22')}
    ${repeats(18,i=>`<g opacity=".26" transform="translate(${i*96-80} ${375+Math.sin(i*.65)*85})">
      ${path('M-17 300L-6 28L-65 -43L-4 0L9 -120L14 20L83 -44L18 45L33 300','#3bab94')}
      ${oval(0,-104,96,132,'#62ce9e')+oval(-56,-55,74,79,'#62ce9e')}</g>`)}
    ${repeats(24,i=>oval(i*67,561+50*Math.sin(i*.53),124,44+60*random(),'#71d589'))}
    ${repeats(19,i=>oval(i*83,605+39*Math.sin(i*.61),140,50+random()*64,'#3ebe87'))}
    ${path('M0 537Q650 641 1440 541V900H0Z','url(#pond)')}
    ${repeats(44,()=>oval(random()*1440,596+random()*131,random()*60+8,random()*4+1,'#dafff785'))}
    ${edge}<g transform="translate(1440) scale(-1 1)">${edge}</g>
    ${path('M0 630Q292 590 664 699Q820 745 1191 662Q1298 634 1440 665V900H0Z','url(#meadow)')}
    ${repeats(105,()=>oval(random()*1440,717+random()*180,random()*19+4,random()*5+2,random()>.5?'#fff98566':'#24894a44'))}
    ${repeats(22,i=>use('daisy',random()*1440,711+random()*194,.18+random()*.35,i*25))}
    ${fg}<g transform="translate(1440) scale(-1 1)">${fg}</g>
    ${repeats(55,()=>oval(random()*1440,random()*663,4,4,'#ffffbf8a'))}
    `);
  }

  function squirrel(won) {
    const outline = '#9b361e';
    const arm = path('M446 425Q523 496 567 430L594 455Q561 572 455 531',fur,outline,7);
    return `
      ${oval(340,690,297,31,'#28694e48')}
      <g class="tail">
      ${path('M346 588 C104 756 4 519 27 362L6 390Q3 287 79 218L43 228C199 31 375 175 305 298C279 350 218 359 179 315Q171 406 287 419Z','url(#tail)',outline,7)}
      ${path('M26 412Q47 289 128 237L86 251Q196 116 296 204C254 129 130 147 51 223L86 214Q14 279 12 375L33 349Z','#ffcb50')}
      ${path('M61 456C76 567 152 624 247 616C155 596 121 537 106 492L102 529ZM268 295Q242 341 198 308Q167 277 199 249 Q176 324 268 295','#d64414')}
      ${path('M65 341Q82 304 108 290M111 272L128 259','none','#ffb42c',11)}
      </g>
      ${path('M245 517C96 481 173 599 264 620M474 515C623 471 567 610 468 624',fur,outline,7)}
      ${path('M281 395C240 487 171 629 285 658Q376 686 469 649C536 619 480 474 450 389Z',fur,outline,7)}
      ${oval(370,557,103,109,cream)}
      ${[-1,1].map(s=>`<g transform="translate(${365+121*s} 628) scale(${s} 1) rotate(26)">
        ${path('M-65 19 C-65 -99 76 -90 67 15 Q59 78 -9 63Q-58 57 -65 19',fur,outline,7)}
        ${oval(-1,15,37,29,'#ffc177')+oval(-35,-16,11,13,'#ffb061')+oval(-5,-28,12,15,'#ffb061')+oval(28,-20,11,13,'#ffb061')}
      </g>`).join('')}
      ${path('M251 423Q185 427 190 489Q208 473 254 461L232 518Q265 515 298 465Z',teal,'#046373',6)}
      ${path('M249 387Q378 416 473 389L476 431Q449 475 374 504Q286 474 249 435Z',teal,'#006778',7)}
      ${path('M310 456Q336 475 372 484Q412 467 432 453','none','#94fff2',6)}
      ${use('starIcon',351,432,.72)}
      <g class="head"><g transform="translate(356 265) rotate(-6)">
      ${use('ear',-131,-122,1.08,-7)}
      <g transform="scale(-1 1)">${use('ear',-131,-122,1.08,-7)}</g>
      ${path('M-184 16Q-190 -159 -8 -164Q173 -169 184 9L217 7Q217 29 199 49L232 51Q218 102 161 124L178 130Q121 181 0 174Q-123 179 -175 132L-155 125Q-216 104 -232 54L-201 51Q-223 30 -223 12Z',fur,outline,7)}
      ${path('M-113 -121Q-70 -156 -5 -154Q66 -155 114 -119Q-10 -149 -113 -121','#ffca55')}
      ${use('tuft',-10,-146,.97)}
      ${path('M0 27C-67 -12 -92 82 -189 53L-172 71L-214 67Q-196 107 -136 119L-154 131Q-111 168 0 171Q111 168 154 131L136 119Q196 107 214 67L172 71L189 53C92 82 67 -12 0 27',cream)}
      ${use('eyePair') + use('freckles',-133,61,.96) + use('freckles',133,61,.96)}
      ${path('M-81 72 Q-24 96 0 63Q22 94 82 71Q48 147 0 146Q-53 143 -81 72',ink,ink,7)}
      ${path('M-39 121Q-4 92 37 121Q5 160 -39 121','#ff7280')}
      ${path('M-31 81L-30 101Q-29 108 -6 106L0 103L6 106Q29 108 30 101L31 81L0 67Z','url(#white)',ink,3)}
      ${path('M0 46V104 M-90 79Q-84 69 -77 68 M90 79Q84 69 77 68 M-80 73Q-28 91 0 65Q26 89 80 73','none',ink,5)}
      ${use('nose',0,40)}
      ${use('flower',-142,-112,1.08,-16)}
      ${won ? use('spark',36,87,1.03) : ''}
      </g></g>
      <g transform="translate(173 449) rotate(-28)">
      ${path('M78 83Q-28 96 -16 -12L36 -19Q46 25 90 23',fur,outline,7)}
      ${path('M-22 8C-69 -20 -24 -103 -14 -48Q-13 -99 7 -90Q23 -86 13 -48Q31 -84 44 -70Q54 -58 38 -32Q72 -44 68 -19Q50 32 -22 8',fur,outline,6)}
      ${oval(3,-14,19,17,'#ffb773')}
      </g>
      ${arm}
      <g transform="translate(572 446) rotate(23)">
      ${path('M-13 -130Q-15 -57 -24 10L-30 126Q-31 160 0 162Q32 162 29 126L24 8Q15 -66 13 -130Z',teal,'#064e6c',7)}
      ${path('M-9 53L-13 119Q-10 146 5 139L9 58Z','#068aab')}
      ${path('M-19 79H13M-18 98H13M-18 117H13','none','#7cfff0',6)}
      ${path('M-17 -250Q5 -271 23 -250L23 -132Q7 -107 -17 -125Z',teal,'#064e6c',6)}
      ${path('M-75 -237H-15V-136H-76L-86 -148L-78 -173L-85 -196L-77 -214Z','url(#white)','#145773',5)}
      ${path('M-73 -217H-22M-75 -190H-22M-73 -165H-22','none','#56d9dc',10)}
      ${path('M-77 -139C-146 -143 -88 -231 -114 -255Q-73 -247 -76 -211Q-74 -179 -77 -139','url(#berry)','#a33451',5)}
      ${path('M-97 -238Q-80 -213 -94 -184Q-102 -159 -82 -148','none','#fff6db',8)}
      </g>
      ${path('M533 442C527 412 556 397 592 411Q611 421 602 438Q612 451 599 466Q602 488 573 489Q529 481 533 442',fur,outline,6)}
      ${path('M602 438L581 433M599 466L576 459','none','#c6461c',5)}
      ${use('spark',591,209,1.22) + use('spark',560,244,.65)}
      ${[ [117,100,.61],[653,369,.48],[641,132,.37],[80,166,.26],[629,563,.78],[699,493,.23] ].map(([x,y,s])=>`<g class="float">${use('bubble',x,y,s)}</g>`).join('')}
    `;
  }

  // Rounded lettering is drawn from strokes so the title is identical offline.
  function lettering() {
    const small = [
      ['M0 0L14 76L42 25L65 76L87 1',36,66,-10],
      ['M0 23L0 67M0 -14L0 -16',151,51,-6],
      ['M2 44L45 31C47 1 4 2 0 34Q-3 80 46 62',188,45,-4],
      ['M0 14L12 68L38 23L57 68L79 14',266,38,0],
      ['M0 24V66M0 -14V-16',382,39,2],
      ['M26 10C-7 10 -9 67 25 67C58 67 59 10 26 10M23 -19L38 -31',421,44,5],
      ['M0 13V68M0 44Q6 13 29 13',506,55,7],
      ['M0 -7V68M40 14L3 44M14 39L42 68',569,61,9],
      ['M47 12V68M44 30C33 -5 -6 12 0 47Q11 86 44 53',637,76,11]
    ];
    const big = [
      ['M4 78C28 140 90 122 90 65V0M47 0H120',89,166,-7],
      ['M0 21V71C0 132 76 108 76 58V20M76 58V104',250,180,-3],
      ['M0 -15V103',386,174,3],
      ['M0 31V101',457,175,5],
      ['M79 18V105M75 41C55 -11 -7 18 2 72Q13 136 74 80',522,177,7]
    ];
    function word(letters,w,c,d) {
      return [[w+26,'#173557',d],[w+26,'#163854',0],[w+6,'#ef973a',4],[w,c,0]]
        .map(([width,color,dy])=>`<g transform="translate(0 ${dy})">${letters.map(([a,x,y,r])=>
          `<g transform="translate(${x} ${y}) rotate(${r})">${path(a,'none',color,width)}</g>`).join('')}</g>`).join('');
    }
    put('logo', `<g transform="translate(1 19) scale(.93)">
      ${word(small,22,'#fffbea',8)}
      ${word(big,49,'#ffce32',11)}
      ${use('flower',457,149,.76,15)}
      ${path('M112 241 Q128 262 148 250M148 152L187 147M237 214L236 233M373 153V182M522 214Q532 197 547 199','none','#fff58b',10)}
      ${use('spark',56,210,.88)+use('spark',646,190,1.2)+use('spark',207,314,.63)}
    </g>`);
  }

  function badge(i) {
    const colors = ['#fa5678','#26d4c3','#9973ed','#ffa334','#63c744','#4ba7f6'];
    return `<g stroke-linejoin="round">
      ${path('M0 57C-78 16 -71 -52 0 -49C72 -52 76 16 0 57','url(#gold)','white',17)}
      ${path('M0 57C-78 16 -71 -52 0 -49C72 -52 76 16 0 57','url(#gold)','#93442a',4)}
      ${oval(-19,1,6,9,ink)+oval(19,1,6,9,ink)}
      ${path('M-9 14 Q0 25 9 14','none',ink,4)}
      ${oval(-30,13,7,5,'#ff8b67')+oval(30,13,7,5,'#ff8b67')}
      ${path('M-53 -19 Q-61 -54 -14 -59L-4 -73 Q2 -80 9 -75L6 -60 Q55 -57 53 -19 Q48 -9 0 -14Q-49 -9 -53 -19',colors[i], 'white',8)}
      ${use(['flower','spark','starIcon','daisy','flower','spark'][i],i===2?2:24,i===2?-59:-43,i===2?.7:.45)}
      ${path('M-36 -35L-30 -41M-22 -32L-13 -42','none','#ffffffa8',6)}
    </g>`;
  }
  symbols();
  woodland();
  put('hero',squirrel(false));
  put('winner',squirrel(true));
  lettering();
  return {put, use, repeats, path, oval, paint, badge};
})();
