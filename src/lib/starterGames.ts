export interface StarterGameDef {
  id: string;
  title: string;
  description: string;
  prompt: string;
  accent: string;
  badge: string;
  html: string;
}

const SNAKE_HTML = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Neon Snake</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; user-select: none; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #070b14; color: #f8fafc; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  .shell { display: flex; flex-direction: column; width: 100%; height: 100%; padding: 10px 12px 12px; gap: 8px; }
  .hud { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; border-radius: 14px; background: rgba(15,23,42,.88); border: 1px solid rgba(148,163,184,.16); }
  .stats { display: flex; align-items: center; gap: 14px; font-size: 13px; font-weight: 700; }
  .stats span strong { color: #34d399; font-variant-numeric: tabular-nums; margin-left: 4px; }
  .stats .best strong { color: #fbbf24; }
  .hud-btns { display: flex; gap: 6px; }
  .icon-btn { background: rgba(30,41,59,.9); color: #e2e8f0; border: 1px solid rgba(148,163,184,.2); border-radius: 10px; padding: 5px 9px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .icon-btn:hover { background: #334155; }
  .stage-wrap { position: relative; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
  canvas { display: block; border-radius: 16px; border: 1.5px solid rgba(52,211,153,.3); background: #0b1220; box-shadow: 0 12px 36px rgba(0,0,0,.45), inset 0 0 30px rgba(16,185,129,.06); touch-action: none; }
  .overlay { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: rgba(7,11,20,.78); backdrop-filter: blur(6px); border-radius: 16px; padding: 18px; }
  .overlay.hidden { display: none; }
  .overlay h1 { margin: 0 0 6px; font-size: 26px; font-weight: 800; color: #34d399; }
  .overlay p { margin: 0 0 14px; font-size: 13px; color: #cbd5e1; max-width: 280px; line-height: 1.6; }
  .primary-btn { border: 0; border-radius: 999px; background: linear-gradient(135deg,#10b981,#059669); color: #052e16; font-weight: 800; font-size: 14px; padding: 11px 28px; cursor: pointer; box-shadow: 0 6px 20px rgba(16,185,129,.35); transition: transform .12s; }
  .primary-btn:hover { transform: scale(1.04); }
  .primary-btn:active { transform: scale(.97); }
  .dpad { display: none; align-items: center; justify-content: center; gap: 6px; padding-top: 2px; }
  .dpad-col { display: flex; flex-direction: column; gap: 6px; align-items: center; }
  .dpad button { width: 46px; height: 42px; border-radius: 12px; border: 1px solid rgba(148,163,184,.25); background: rgba(15,23,42,.92); color: #e2e8f0; font-size: 18px; font-weight: 700; cursor: pointer; }
  .dpad button:active { background: #10b981; color: #052e16; }
  @media (max-width: 720px), (pointer: coarse) { .dpad { display: flex; } }
  .mode-row { display: flex; gap: 6px; margin-bottom: 14px; }
  .mode-pill { border: 1px solid rgba(148,163,184,.28); background: rgba(15,23,42,.85); color: #cbd5e1; border-radius: 999px; padding: 5px 12px; font-size: 11px; font-weight: 600; cursor: pointer; }
  .mode-pill.active { background: rgba(16,185,129,.22); border-color: #34d399; color: #6ee7b7; }
</style>
</head>
<body>
<div class="shell">
  <div class="hud">
    <div class="stats">
      <span>Score: <strong id="score">0</strong></span>
      <span class="best">Best: <strong id="best">0</strong></span>
      <span>Speed: <strong id="lvl">1</strong></span>
    </div>
    <div class="hud-btns">
      <button type="button" class="icon-btn" id="pauseBtn">Pause</button>
      <button type="button" class="icon-btn" id="soundBtn">🔊</button>
    </div>
  </div>

  <div class="stage-wrap" id="wrap">
    <canvas id="c" dir="ltr"></canvas>
    <div class="overlay" id="overlay">
      <h1 id="ovTitle">Neon Snake</h1>
      <p id="ovText">Move with Arrow keys, WASD, or swipe. Collect glowing apples and grow longer!</p>
      <div class="mode-row">
        <button type="button" class="mode-pill active" data-mode="wrap">Wrap walls</button>
        <button type="button" class="mode-pill" data-mode="wall">Solid walls</button>
      </div>
      <button type="button" class="primary-btn" id="startBtn">Start game</button>
    </div>
  </div>

  <div class="dpad" dir="ltr" aria-label="Direction pad">
    <button type="button" data-dir="-1,0" aria-label="Left">◀</button>
    <div class="dpad-col">
      <button type="button" data-dir="0,-1" aria-label="Up">▲</button>
      <button type="button" data-dir="0,1" aria-label="Down">▼</button>
    </div>
    <button type="button" data-dir="1,0" aria-label="Right">▶</button>
  </div>
</div>

<script>
(function(){
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const wrap = document.getElementById('wrap');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const lvlEl = document.getElementById('lvl');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ovTitle');
  const ovText = document.getElementById('ovText');
  const startBtn = document.getElementById('startBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const soundBtn = document.getElementById('soundBtn');

  const GRID = 20;
  let cell = 20, size = 400;
  let snake = [], dir = {x: 1, y: 0}, queue = [];
  let food = {x: 10, y: 10}, bonus = null, bonusTimer = 0;
  let score = 0, best = 0, running = false, paused = false;
  let wrapWalls = true, soundOn = true, tickAcc = 0, lastTs = 0;
  let particles = [];

  try { best = Number(localStorage.getItem('sia_snake_best') || 0) || 0; } catch(e) { best = 0; }
  bestEl.textContent = best;

  let actx = null;
  function beep(freq, dur, type){
    if (!soundOn) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.08, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur);
    } catch(e){}
  }

  function resize(){
    const rect = wrap.getBoundingClientRect();
    const minSide = Math.max(220, Math.floor(Math.min(rect.width - 6, rect.height - 6)));
    cell = Math.floor(minSide / GRID);
    size = cell * GRID;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function spawnFood(){
    let tries = 0;
    while (tries++ < 500) {
      const x = Math.floor(Math.random() * GRID);
      const y = Math.floor(Math.random() * GRID);
      if (!snake.some(s => s.x === x && s.y === y)) {
        food = {x, y};
        return;
      }
    }
  }

  function burst(gx, gy, color){
    const cx = (gx + 0.5) * cell, cy = (gy + 0.5) * cell;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 2.8;
      particles.push({x: cx, y: cy, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp, life: 1, color});
    }
  }

  function reset(){
    snake = [{x: 9, y: 10}, {x: 8, y: 10}, {x: 7, y: 10}];
    dir = {x: 1, y: 0};
    queue = [];
    score = 0; bonus = null; bonusTimer = 0; particles = [];
    scoreEl.textContent = '0';
    lvlEl.textContent = '1';
    paused = false;
    pauseBtn.textContent = 'Pause';
    spawnFood();
  }

  function start(){
    reset();
    running = true;
    overlay.classList.add('hidden');
    tickAcc = 0;
    lastTs = performance.now();
    try { window.focus(); } catch(e){}
    beep(520, 0.08, 'triangle');
  }

  function gameOver(){
    running = false;
    beep(170, 0.28, 'sawtooth');
    if (score > best) {
      best = score;
      bestEl.textContent = best;
      try { localStorage.setItem('sia_snake_best', String(best)); } catch(e){}
    }
    ovTitle.textContent = 'Game over!';
    ovText.textContent = 'Score: ' + score + ' · Best: ' + best;
    startBtn.textContent = 'Play again';
    overlay.classList.remove('hidden');
  }

  function pushDir(nx, ny){
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (nx === -last.x && ny === -last.y) return;
    if (nx === last.x && ny === last.y) return;
    if (queue.length < 2) queue.push({x: nx, y: ny});
  }

  function step(){
    if (queue.length) dir = queue.shift();
    let nx = snake[0].x + dir.x;
    let ny = snake[0].y + dir.y;
    if (wrapWalls) {
      if (nx < 0) nx = GRID - 1;
      if (nx >= GRID) nx = 0;
      if (ny < 0) ny = GRID - 1;
      if (ny >= GRID) ny = 0;
    } else if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
      return gameOver();
    }
    const ate = (nx === food.x && ny === food.y);
    const bodyToCheck = ate ? snake : snake.slice(0, -1);
    if (bodyToCheck.some(s => s.x === nx && s.y === ny)) return gameOver();

    snake.unshift({x: nx, y: ny});
    if (ate) {
      score += 10;
      scoreEl.textContent = score;
      lvlEl.textContent = String(1 + Math.floor(score / 50));
      burst(food.x, food.y, '#fb7185');
      beep(620 + Math.min(score * 3, 280), 0.08, 'sine');
      spawnFood();
      if (score % 60 === 0 && !bonus) {
        let tries = 0;
        while (tries++ < 200) {
          const bx = Math.floor(Math.random() * GRID), by = Math.floor(Math.random() * GRID);
          if (!snake.some(s => s.x === bx && s.y === by) && (bx !== food.x || by !== food.y)) {
            bonus = {x: bx, y: by}; bonusTimer = 6.5; break;
          }
        }
      }
    } else if (bonus && nx === bonus.x && ny === bonus.y) {
      score += 30;
      scoreEl.textContent = score;
      burst(bonus.x, bonus.y, '#fbbf24');
      beep(880, 0.14, 'triangle');
      bonus = null;
    } else {
      snake.pop();
    }
  }

  function draw(now){
    ctx.clearRect(0, 0, size, size);
    // Subtle grid
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(148,163,184,0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID; i++) {
      const p = i * cell + 0.5;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    }
    const pulse = 0.85 + Math.sin(now * 0.008) * 0.15;
    // Food
    ctx.save();
    ctx.shadowColor = '#fb7185'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc((food.x + 0.5)*cell, (food.y + 0.5)*cell, cell * 0.36 * pulse, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
    // Bonus golden star
    if (bonus) {
      ctx.save();
      ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc((bonus.x + 0.5)*cell, (bonus.y + 0.5)*cell, cell * 0.42 * pulse, 0, Math.PI*2);
      ctx.fill();
      ctx.restore();
    }
    // Snake
    for (let i = snake.length - 1; i >= 0; i--) {
      const s = snake[i];
      const pad = i === 0 ? 1 : 2;
      const r = Math.max(4, cell * 0.3);
      const t = 1 - (i / Math.max(1, snake.length)) * 0.45;
      ctx.fillStyle = i === 0 ? '#6ee7b7' : 'rgba(16,185,129,' + t.toFixed(2) + ')';
      ctx.beginPath();
      const x = s.x * cell + pad, y = s.y * cell + pad, w = cell - pad*2;
      ctx.roundRect ? ctx.roundRect(x, y, w, w, r) : ctx.rect(x, y, w, w);
      ctx.fill();
      if (i === 0) {
        ctx.fillStyle = '#052e16';
        const ex = (s.x + 0.5 + dir.x * 0.18) * cell;
        const ey = (s.y + 0.5 + dir.y * 0.18) * cell;
        const ox = -dir.y * cell * 0.16, oy = dir.x * cell * 0.16;
        ctx.beginPath(); ctx.arc(ex + ox, ey + oy, Math.max(2, cell*0.1), 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex - ox, ey - oy, Math.max(2, cell*0.1), 0, Math.PI*2); ctx.fill();
      }
    }
    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= 0.04;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI*2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function loop(ts){
    const dt = Math.min(0.05, Math.max(0, (ts - (lastTs || ts)) / 1000));
    lastTs = ts;
    if (running && !paused) {
      if (bonus) { bonusTimer -= dt; if (bonusTimer <= 0) bonus = null; }
      const speed = Math.min(16, 7.5 + Math.floor(score / 40) * 1.1);
      const interval = 1 / speed;
      tickAcc += dt;
      while (tickAcc >= interval && running) {
        tickAcc -= interval;
        step();
      }
    }
    draw(ts);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') pushDir(0, -1);
    else if (k === 'arrowdown' || k === 's') pushDir(0, 1);
    else if (k === 'arrowleft' || k === 'a') pushDir(-1, 0);
    else if (k === 'arrowright' || k === 'd') pushDir(1, 0);
    else if (k === ' ' || k === 'enter') {
      if (!running) start();
    } else if (k === 'p') {
      if (running) { paused = !paused; pauseBtn.textContent = paused ? 'Resume' : 'Pause'; }
    }
  });

  // Touch swipe controls
  let tx = 0, ty = 0;
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0]; tx = t.clientX; ty = t.clientY;
  }, { passive: true });
  canvas.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - tx, dy = t.clientY - ty;
    if (Math.hypot(dx, dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) pushDir(dx > 0 ? 1 : -1, 0);
    else pushDir(0, dy > 0 ? 1 : -1);
  }, { passive: true });

  document.querySelectorAll('.dpad button').forEach(btn => {
    const handler = (e) => {
      e.preventDefault();
      if (!running) start();
      const [x, y] = btn.dataset.dir.split(',').map(Number);
      pushDir(x, y);
    };
    btn.addEventListener('pointerdown', handler);
  });

  document.querySelectorAll('.mode-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      wrapWalls = btn.dataset.mode === 'wrap';
    });
  });

  startBtn.addEventListener('click', start);
  pauseBtn.addEventListener('click', () => {
    if (!running) return;
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  });
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? '🔊' : '🔇';
  });
})();
</script>
</body>
</html>`;

const BREAKOUT_HTML = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Brick Breaker</title>
<style>
  * { box-sizing: border-box; user-select: none; }
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #070b14; color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }
  .shell { display: flex; flex-direction: column; width: 100%; height: 100%; padding: 10px 12px 12px; gap: 8px; }
  .hud { display: flex; align-items: center; justify-content: space-between; padding: 6px 12px; border-radius: 14px; background: rgba(15,23,42,.9); border: 1px solid rgba(148,163,184,.16); font-size: 13px; font-weight: 700; }
  .hud span strong { color: #38bdf8; font-variant-numeric: tabular-nums; margin-left: 4px; }
  .stage { position: relative; flex: 1; min-height: 0; }
  canvas { display: block; width: 100%; height: 100%; border-radius: 16px; border: 1.5px solid rgba(56,189,248,.3); background: #0b1220; touch-action: none; }
  .overlay { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: rgba(7,11,20,.78); backdrop-filter: blur(6px); border-radius: 16px; padding: 18px; }
  .overlay.hidden { display: none; }
  h1 { margin: 0 0 6px; font-size: 26px; color: #38bdf8; }
  p { margin: 0 0 16px; font-size: 13px; color: #cbd5e1; }
  button.primary { border: 0; border-radius: 999px; background: linear-gradient(135deg,#38bdf8,#0284c7); color: #082f49; font-weight: 800; font-size: 14px; padding: 11px 28px; cursor: pointer; }
</style>
</head>
<body>
<div class="shell">
  <div class="hud">
    <span>Score: <strong id="score">0</strong></span>
    <span>Level: <strong id="lvl">1</strong></span>
    <span>Lives: <strong id="lives">3</strong></span>
  </div>
  <div class="stage" id="stage">
    <canvas id="c" dir="ltr"></canvas>
    <div class="overlay" id="ov">
      <h1 id="ovT">Brick Breaker</h1>
      <p id="ovP">Move the paddle with mouse, touch, or arrow keys to shatter every glowing brick.</p>
      <button type="button" class="primary" id="startBtn">Start game</button>
    </div>
  </div>
</div>
<script>
(function(){
  const c = document.getElementById('c'), ctx = c.getContext('2d'), stage = document.getElementById('stage');
  const scoreEl = document.getElementById('score'), lvlEl = document.getElementById('lvl'), livesEl = document.getElementById('lives');
  const ov = document.getElementById('ov'), ovT = document.getElementById('ovT'), ovP = document.getElementById('ovP'), startBtn = document.getElementById('startBtn');
  let W=600, H=400, running=false, score=0, lives=3, lvl=1, keys={};
  let paddle={x:250,w:100,h:12}, ball={x:300,y:280,vx:220,vy:-250,r:8}, bricks=[], particles=[], last=0;
  const COLORS=['#f43f5e','#fb923c','#facc15','#34d399','#38bdf8'];
  function resize(){
    const r = stage.getBoundingClientRect();
    W = Math.max(260, r.width); H = Math.max(220, r.height);
    const dpr = Math.min(window.devicePixelRatio||1,2);
    c.width = W*dpr; c.height = H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
    paddle.w = Math.max(72, Math.min(120, W*0.2));
    paddle.x = Math.min(Math.max(0, paddle.x), W - paddle.w);
  }
  window.addEventListener('resize', resize); resize();
  function buildBricks(){
    bricks=[]; const rows = Math.min(6, 3+lvl), cols = 8, gap = 6, pad = 16;
    const bw = (W - pad*2 - gap*(cols-1))/cols, bh = 20;
    for(let r=0;r<rows;r++) for(let col=0;col<cols;col++){
      bricks.push({x:pad+col*(bw+gap),y:40+r*(bh+gap),w:bw,h:bh,alive:true,color:COLORS[r%COLORS.length]});
    }
  }
  function resetBall(){
    ball.x=W/2; ball.y=H-52;
    const sp = 250 + lvl*26;
    ball.vx = (Math.random()>0.5?1:-1)*sp*0.72; ball.vy = -sp*0.86;
  }
  function start(){
    score=0; lives=3; lvl=1; particles=[];
    scoreEl.textContent=score; livesEl.textContent=lives; lvlEl.textContent=lvl;
    paddle.x = (W-paddle.w)/2; buildBricks(); resetBall();
    running=true; ov.classList.add('hidden'); last=performance.now();
    try{window.focus();}catch(e){}
  }
  function burst(x,y,col){
    for(let i=0;i<8;i++){const a=Math.random()*6.28,s=1+Math.random()*3; particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,l:1,col});}
  }
  function loop(ts){
    const dt = Math.min(0.04, Math.max(0,(ts-(last||ts))/1000)); last=ts;
    if(running){
      const ps = 440;
      if(keys.left) paddle.x -= ps*dt;
      if(keys.right) paddle.x += ps*dt;
      paddle.x = Math.max(0, Math.min(W-paddle.w, paddle.x));
      ball.x += ball.vx*dt; ball.y += ball.vy*dt;
      if(ball.x < ball.r){ball.x=ball.r; ball.vx=Math.abs(ball.vx);}
      if(ball.x > W-ball.r){ball.x=W-ball.r; ball.vx=-Math.abs(ball.vx);}
      if(ball.y < ball.r){ball.y=ball.r; ball.vy=Math.abs(ball.vy);}
      const py = H-28;
      if(ball.vy>0 && ball.y+ball.r>=py && ball.y-ball.r<=py+paddle.h && ball.x>=paddle.x-4 && ball.x<=paddle.x+paddle.w+4){
        const rel = ((ball.x - (paddle.x+paddle.w/2))/(paddle.w/2));
        const sp = Math.hypot(ball.vx, ball.vy);
        ball.vx = Math.sin(rel*1.08)*sp;
        ball.vy = -Math.abs(Math.cos(rel*1.08)*sp);
        ball.y = py - ball.r;
      }
      let aliveCount=0;
      for(const b of bricks){
        if(!b.alive) continue;
        aliveCount++;
        if(ball.x+ball.r>b.x && ball.x-ball.r<b.x+b.w && ball.y+ball.r>b.y && ball.y-ball.r<b.y+b.h){
          b.alive=false; ball.vy=-ball.vy; score+=10; scoreEl.textContent=score;
          burst(b.x+b.w/2, b.y+b.h/2, b.color); aliveCount--;
        }
      }
      if(aliveCount===0){ lvl++; lvlEl.textContent=lvl; buildBricks(); resetBall(); }
      if(ball.y > H+ball.r){
        lives--; livesEl.textContent=lives;
        if(lives<=0){
          running=false; ovT.textContent='Game over!'; ovP.textContent='Total score: '+score;
          startBtn.textContent='Play again'; ov.classList.remove('hidden');
        } else resetBall();
      }
    }
    ctx.fillStyle='#0b1220'; ctx.fillRect(0,0,W,H);
    for(const b of bricks) if(b.alive){
      ctx.fillStyle=b.color; ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(b.x,b.y,b.w,b.h,5) : ctx.rect(b.x,b.y,b.w,b.h); ctx.fill();
    }
    ctx.fillStyle='#38bdf8'; ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(paddle.x,H-28,paddle.w,paddle.h,6) : ctx.rect(paddle.x,H-28,paddle.w,paddle.h); ctx.fill();
    ctx.save(); ctx.shadowColor='#f8fafc'; ctx.shadowBlur=12; ctx.fillStyle='#f8fafc';
    ctx.beginPath(); ctx.arc(ball.x,ball.y,ball.r,0,6.28); ctx.fill(); ctx.restore();
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i]; p.x+=p.vx; p.y+=p.vy; p.l-=0.04;
      if(p.l<=0){particles.splice(i,1);continue;}
      ctx.globalAlpha=p.l; ctx.fillStyle=p.col; ctx.fillRect(p.x-2,p.y-2,4,4);
    }
    ctx.globalAlpha=1;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  const moveTo = (cx)=>{ const r=c.getBoundingClientRect(); paddle.x = Math.max(0, Math.min(W-paddle.w, cx-r.left-paddle.w/2)); };
  c.addEventListener('pointermove', e => { if(running) moveTo(e.clientX); });
  c.addEventListener('touchmove', e => { if(running && e.touches[0]) moveTo(e.touches[0].clientX); }, {passive:true});
  window.addEventListener('keydown', e => {
    const k=e.key.toLowerCase();
    if(k==='arrowleft'||k==='a') keys.left=true;
    if(k==='arrowright'||k==='d') keys.right=true;
    if((k===' '||k==='enter') && !running) start();
  });
  window.addEventListener('keyup', e => {
    const k=e.key.toLowerCase();
    if(k==='arrowleft'||k==='a') keys.left=false;
    if(k==='arrowright'||k==='d') keys.right=false;
  });
  startBtn.addEventListener('click', start);
})();
</script>
</body>
</html>`;

const DODGE_HTML = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Meteor Dodge</title>
<style>
  * { box-sizing: border-box; user-select: none; }
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #050712; color: #f8fafc; font-family: system-ui, sans-serif; }
  .shell { display: flex; flex-direction: column; width: 100%; height: 100%; padding: 10px 12px 12px; gap: 8px; }
  .hud { display: flex; align-items: center; justify-content: space-between; padding: 6px 12px; border-radius: 14px; background: rgba(15,23,42,.88); border: 1px solid rgba(167,139,250,.22); font-size: 13px; font-weight: 700; }
  .hud strong { color: #a78bfa; margin-left: 4px; }
  .stage { position: relative; flex: 1; min-height: 0; }
  canvas { display: block; width: 100%; height: 100%; border-radius: 16px; border: 1.5px solid rgba(167,139,250,.3); background: #070a18; touch-action: none; }
  .ov { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: rgba(5,7,18,.78); backdrop-filter: blur(6px); border-radius: 16px; padding: 18px; }
  .ov.hidden { display: none; }
  h1 { margin: 0 0 6px; font-size: 26px; color: #c4b5fd; }
  p { margin: 0 0 16px; font-size: 13px; color: #cbd5e1; }
  button { border: 0; border-radius: 999px; background: linear-gradient(135deg,#8b5cf6,#6366f1); color: #fff; font-weight: 800; font-size: 14px; padding: 11px 28px; cursor: pointer; }
</style>
</head>
<body>
<div class="shell">
  <div class="hud">
    <span>Score: <strong id="score">0</strong></span>
    <span>Best: <strong id="best">0</strong></span>
  </div>
  <div class="stage" id="stage">
    <canvas id="c" dir="ltr"></canvas>
    <div class="ov" id="ov">
      <h1 id="ovT">Meteor Dodge</h1>
      <p id="ovP">Pilot your ship with arrow keys, mouse, or touch and dodge falling meteors!</p>
      <button type="button" id="startBtn">Start game</button>
    </div>
  </div>
</div>
<script>
(function(){
  const c=document.getElementById('c'), ctx=c.getContext('2d'), stage=document.getElementById('stage');
  const sEl=document.getElementById('score'), bEl=document.getElementById('best');
  const ov=document.getElementById('ov'), ovT=document.getElementById('ovT'), ovP=document.getElementById('ovP'), btn=document.getElementById('startBtn');
  let W=600,H=400,running=false,score=0,best=0,ship={x:300,y:340},rocks=[],stars=[],keys={},spawnT=0,last=0;
  try{best=Number(localStorage.getItem('sia_dodge_best')||0)||0;}catch(e){} bEl.textContent=best;
  function resize(){
    const r=stage.getBoundingClientRect(); W=Math.max(260,r.width); H=Math.max(220,r.height);
    const dpr=Math.min(window.devicePixelRatio||1,2); c.width=W*dpr; c.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
    ship.y=H-46; ship.x=Math.min(Math.max(22,ship.x),W-22);
    if(!stars.length) for(let i=0;i<50;i++) stars.push({x:Math.random()*W,y:Math.random()*H,s:1+Math.random()*2,v:20+Math.random()*60});
  }
  window.addEventListener('resize',resize); resize();
  function start(){
    score=0; rocks=[]; spawnT=0; ship.x=W/2; ship.y=H-46; sEl.textContent='0';
    running=true; ov.classList.add('hidden'); last=performance.now();
    try{window.focus();}catch(e){}
  }
  function end(){
    running=false;
    if(score>best){best=Math.floor(score); bEl.textContent=best; try{localStorage.setItem('sia_dodge_best',String(best));}catch(e){}}
    ovT.textContent='Impact!'; ovP.textContent='Score: '+Math.floor(score)+' · Best: '+best;
    btn.textContent='Play again'; ov.classList.remove('hidden');
  }
  function loop(ts){
    const dt=Math.min(0.04,Math.max(0,(ts-(last||ts))/1000)); last=ts;
    ctx.fillStyle='#070a18'; ctx.fillRect(0,0,W,H);
    ctx.fillStyle='rgba(255,255,255,0.65)';
    for(const st of stars){ st.y+=st.v*dt; if(st.y>H){st.y=0; st.x=Math.random()*W;} ctx.fillRect(st.x,st.y,st.s,st.s); }
    if(running){
      score += dt*15; sEl.textContent=Math.floor(score);
      if(keys.left) ship.x -= 360*dt;
      if(keys.right) ship.x += 360*dt;
      ship.x = Math.max(22, Math.min(W-22, ship.x));
      spawnT -= dt;
      if(spawnT<=0){
        const r = 12+Math.random()*18;
        rocks.push({x:r+Math.random()*(W-2*r),y:-r,r,vy:140+Math.random()*120+score*0.6,rot:Math.random()*6,vr:(Math.random()-0.5)*3});
        spawnT = Math.max(0.24, 0.72 - score*0.0022);
      }
      for(let i=rocks.length-1;i>=0;i--){
        const rk=rocks[i]; rk.y+=rk.vy*dt; rk.rot+=rk.vr*dt;
        if(Math.hypot(rk.x-ship.x, rk.y-ship.y) < rk.r+12) return end();
        if(rk.y > H+rk.r) rocks.splice(i,1);
      }
    }
    for(const rk of rocks){
      ctx.save(); ctx.translate(rk.x,rk.y); ctx.rotate(rk.rot);
      ctx.fillStyle='#64748b'; ctx.strokeStyle='#94a3b8'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(0,0,rk.r,0,6.28); ctx.fill(); ctx.stroke();
      ctx.fillStyle='#475569'; ctx.beginPath(); ctx.arc(-rk.r*0.3,-rk.r*0.2,rk.r*0.28,0,6.28); ctx.fill();
      ctx.restore();
    }
    ctx.save(); ctx.translate(ship.x,ship.y);
    ctx.shadowColor='#8b5cf6'; ctx.shadowBlur=16; ctx.fillStyle='#a78bfa';
    ctx.beginPath(); ctx.moveTo(0,-18); ctx.lineTo(14,14); ctx.lineTo(0,8); ctx.lineTo(-14,14); ctx.closePath(); ctx.fill();
    ctx.restore();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  const mv=(cx)=>{const r=c.getBoundingClientRect(); ship.x=Math.max(22,Math.min(W-22,cx-r.left));};
  c.addEventListener('pointermove', e=>{if(running) mv(e.clientX);});
  c.addEventListener('touchmove', e=>{if(running && e.touches[0]) mv(e.touches[0].clientX);},{passive:true});
  window.addEventListener('keydown', e=>{const k=e.key.toLowerCase(); if(k==='arrowleft'||k==='a')keys.left=true; if(k==='arrowright'||k==='d')keys.right=true; if((k===' '||k==='enter')&&!running)start();});
  window.addEventListener('keyup', e=>{const k=e.key.toLowerCase(); if(k==='arrowleft'||k==='a')keys.left=false; if(k==='arrowright'||k==='d')keys.right=false;});
  btn.addEventListener('click', start);
})();
</script>
</body>
</html>`;

const MEMORY_HTML = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Memory Match</title>
<style>
  * { box-sizing: border-box; user-select: none; }
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #090d16; color: #f8fafc; font-family: system-ui, sans-serif; }
  .shell { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 100%; padding: 14px; gap: 12px; }
  .hud { width: min(420px, 100%); display: flex; align-items: center; justify-content: space-between; padding: 8px 14px; border-radius: 14px; background: rgba(15,23,42,.9); border: 1px solid rgba(148,163,184,.18); font-size: 13px; font-weight: 700; }
  .hud strong { color: #fbbf24; margin-left: 4px; }
  .grid { width: min(420px, 100%); display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .card { aspect-ratio: 1; border-radius: 14px; border: 1px solid rgba(148,163,184,.2); background: linear-gradient(135deg,#1e293b,#0f172a); color: #fff; font-size: clamp(22px, 6vw, 34px); display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .15s, background .15s, border-color .15s; }
  .card:hover { transform: scale(1.03); border-color: #fbbf24; }
  .card.open, .card.matched { background: linear-gradient(135deg,#334155,#1e293b); border-color: #fbbf24; }
  .card.matched { border-color: #34d399; background: rgba(16,185,129,.22); }
  .restart { border: 0; border-radius: 999px; background: linear-gradient(135deg,#fbbf24,#f59e0b); color: #451a03; font-weight: 800; font-size: 13px; padding: 9px 22px; cursor: pointer; }
  .win { font-size: 14px; font-weight: 700; color: #34d399; min-height: 20px; }
</style>
</head>
<body>
<div class="shell">
  <div class="hud">
    <span>Moves: <strong id="moves">0</strong></span>
    <span>Pairs: <strong id="pairs">0/8</strong></span>
    <button type="button" class="restart" id="resetBtn">Reset</button>
  </div>
  <div class="grid" id="grid"></div>
  <div class="win" id="win"></div>
</div>
<script>
(function(){
  const icons = ['🚀','🐱','⚡','🎮','🌙','🔥','💎','🍕'];
  const grid = document.getElementById('grid'), movesEl = document.getElementById('moves'), pairsEl = document.getElementById('pairs'), winEl = document.getElementById('win');
  let flipped=[], matched=0, moves=0, lock=false;
  function init(){
    const deck=[...icons,...icons].sort(()=>Math.random()-0.5);
    grid.innerHTML=''; flipped=[]; matched=0; moves=0; lock=false;
    movesEl.textContent='0'; pairsEl.textContent='0/8'; winEl.textContent='';
    deck.forEach(icon=>{
      const b=document.createElement('button');
      b.type='button'; b.className='card'; b.textContent='❓'; b.dataset.icon=icon;
      b.addEventListener('click', ()=>{
        if(lock || b.classList.contains('open') || b.classList.contains('matched')) return;
        b.classList.add('open'); b.textContent=icon; flipped.push(b);
        if(flipped.length===2){
          moves++; movesEl.textContent=moves;
          const [a,c]=flipped;
          if(a.dataset.icon===c.dataset.icon){
            a.classList.add('matched'); c.classList.add('matched'); flipped=[];
            matched++; pairsEl.textContent=matched+'/8';
            if(matched===8) winEl.textContent='🎉 Nice! Completed in '+moves+' moves';
          } else {
            lock=true;
            setTimeout(()=>{ a.classList.remove('open'); c.classList.remove('open'); a.textContent='❓'; c.textContent='❓'; flipped=[]; lock=false; }, 650);
          }
        }
      });
      grid.appendChild(b);
    });
  }
  document.getElementById('resetBtn').addEventListener('click', init);
  init();
})();
</script>
</body>
</html>`;

export const STARTER_GAMES: StarterGameDef[] = [
  {
    id: "starter_snake",
    title: "Neon Snake",
    description: "Arrow keys, WASD, or swipe — wrap or solid walls with sound effects.",
    prompt: "Fast neon snake game with touch controls, sound effects, and two wall modes",
    accent: "emerald",
    badge: "Ready now",
    html: SNAKE_HTML,
  },
  {
    id: "starter_breakout",
    title: "Brick Breaker",
    description: "Move the paddle with mouse, touch, or arrows and clear every level.",
    prompt: "Multi-level brick breaker arcade game",
    accent: "sky",
    badge: "Ready now",
    html: BREAKOUT_HTML,
  },
  {
    id: "starter_dodge",
    title: "Meteor Dodge",
    description: "Pilot your spacecraft and dodge accelerating meteors for a high score.",
    prompt: "Space meteor dodge survival game",
    accent: "violet",
    badge: "Ready now",
    html: DODGE_HTML,
  },
  {
    id: "starter_memory",
    title: "Memory Match",
    description: "Match all emoji pairs in as few moves as possible.",
    prompt: "Card matching memory puzzle game",
    accent: "amber",
    badge: "Ready now",
    html: MEMORY_HTML,
  },
];

/**
 * Instant match for classic Snake requests when user just wants a solid playable Snake game
 * right away (they can still edit it with any AI command like "اجعلها أسرع" or "لون أحمر").
 */
export function matchStarterGameByPrompt(prompt: string): StarterGameDef | null {
  const p = prompt.toLowerCase().replace(/[أإآ]/g, "ا");
  const isCustomHeavy =
    /(ثلاثي|3d|قصة|متاهة|مراحل|قتال|سيارات|زومبي|فضاء.*ثعبان|ثعبان.*ثلاثي)/.test(p);
  if (isCustomHeavy) return null;

  if (/(ثعبان|حية|سنيك|\bsnake\b)/.test(p) && !/(عدل|غير|اضف|\bedit\b|\bchange\b|\badd\b)/.test(p)) {
    return STARTER_GAMES[0];
  }
  return null;
}
