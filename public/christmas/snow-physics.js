/* Decorative snow simulation; no interaction interception or dependencies. */
(function () {
  const root = document.documentElement,
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let canvas,
    ctx,
    raf = 0,
    last = 0,
    scan = 0,
    w = 0,
    h = 0,
    flakes = [],
    ledges = [],
    pointer = null,
    active = false;
  let tilt = 0,
    gravity = 0;
  function orientation(e) {
    if (e.gamma == null || e.beta == null) return;
    const angle =
      ((screen.orientation?.angle || window.orientation || 0) * Math.PI) / 180;
    tilt = Math.max(
      -1,
      Math.min(1, (e.gamma * Math.cos(angle) + e.beta * Math.sin(angle)) / 35)
    );
  }
  let sensorStarted = false;
  function enableTilt() {
    if (sensorStarted || !active || !window.DeviceOrientationEvent) return;
    sensorStarted = true;
    const listen = () =>
      window.addEventListener('deviceorientation', orientation, {
        passive: true,
      });
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission()
        .then((p) => {
          if (p === 'granted') listen();
        })
        .catch(() => {});
    } else listen();
  }
  const selector = '.borderBox,.feed-comment-body,.panel';
  const rand = (a, b) => a + Math.random() * (b - a);
  function spawn(x = rand(0, w), y = -12, fall = false) {
    if (flakes.length >= 180) return;
    flakes.push({
      x,
      y,
      vx: fall ? rand(-65, 65) : rand(-12, 12),
      vy: fall ? rand(12, 45) : rand(22, 66),
      r: rand(1, 2.8),
      phase: rand(0, 6.28),
      age: 0,
      fall,
      spin: rand(-1, 1),
    });
  }
  function resize() {
    w = innerWidth;
    h = innerHeight;
    const d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * d;
    canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    scan = 0;
  }
  function measure() {
    const old = new Map(ledges.map((l) => [l.el, l]));
    ledges = [];
    for (const el of document.querySelectorAll(selector)) {
      const r = el.getBoundingClientRect();
      if (
        r.width < 100 ||
        r.height < 32 ||
        r.bottom < 0 ||
        r.top > h ||
        r.right < 0 ||
        r.left > w
      )
        continue;
      if (
        ledges.some(
          (l) => Math.abs(l.y - r.top) < 3 && Math.abs(l.x - r.left) < 3
        )
      )
        continue;
      const radius = Math.min(
        r.width / 4,
        parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
      );
      const n = Math.max(4, Math.ceil((r.width - radius * 2) / 7));
      let l = old.get(el);
      if (!l || l.snow.length !== n) l = { el, snow: new Float32Array(n) };
      Object.assign(l, {
        x: r.left + radius,
        y: r.top - 0.5,
        width: r.width - radius * 2,
        step: (r.width - radius * 2) / n,
      });
      ledges.push(l);
    }
    ledges.sort((a, b) => a.y - b.y);
  }
  function brush(e) {
    enableTilt();
    pointer = { x: e.clientX, y: e.clientY, t: performance.now() };
  }
  function shake(l, i, amount) {
    const a = Math.min(l.snow[i], amount);
    if (a < 0.25) return;
    l.snow[i] -= a;
    for (let j = 0; j < Math.ceil(a / 2); j++)
      spawn(l.x + (i + 0.5) * l.step, l.y - a, true);
  }
  function frame(now) {
    if (!active) return;
    const dt = Math.min(0.04, (now - last) / 1000 || 0.016);
    last = now;
    gravity += (tilt - gravity) * Math.min(1, dt * 5);
    ctx.clearRect(0, 0, w, h);
    if (now - scan > 32) {
      measure();
      scan = now;
    }
    const target = w < 650 ? 70 : 120;
    if (flakes.length < target && Math.random() < dt * 45) {
      const l = ledges[Math.floor(Math.random() * ledges.length)];
      if (l && l.y > 30 && Math.random() < 0.55)
        spawn(rand(l.x, l.x + l.width), Math.max(-12, l.y - rand(65, 180)));
      else spawn();
    }
    for (const l of ledges) {
      if (Math.abs(gravity) > 0.12) {
        const direction = gravity > 0 ? 1 : -1;
        const n = l.snow.length;
        for (let k = 0; k < n; k++) {
          const i = direction > 0 ? n - 1 - k : k;
          const j = i + direction;
          const amount = Math.min(
            l.snow[i],
            Math.abs(gravity) * dt * 9 * l.snow[i]
          );
          if (j >= 0 && j < n) {
            l.snow[i] -= amount;
            l.snow[j] += amount;
          } else if (amount > 0.01) {
            l.snow[i] -= amount;
            l.spill = (l.spill || 0) + amount;
            if (l.spill > 1.2) {
              l.spill -= 1.2;
              spawn(direction > 0 ? l.x + l.width + 2 : l.x - 2, l.y - 2, true);
              const f = flakes[flakes.length - 1];
              if (f) f.vx = direction * rand(45, 85);
            }
          }
        }
      }
      for (let i = 0; i < l.snow.length; i++) {
        let depth = l.snow[i];
        if (
          pointer &&
          now - pointer.t < 150 &&
          Math.abs(pointer.y - l.y) < 36 &&
          Math.abs(pointer.x - (l.x + (i + 0.5) * l.step)) < 38
        )
          shake(l, i, dt * 35);
        if (depth > 8 && Math.random() < dt * 0.8) shake(l, i, 2.5);
        if (i === 0 || i === l.snow.length - 1) {
          if (depth > 3 && Math.random() < dt * 2) shake(l, i, 1.5);
        } else if (depth > l.snow[i + 1] + 2) {
          const a = Math.min(dt * 2, depth - l.snow[i + 1]);
          l.snow[i] -= a;
          l.snow[i + 1] += a;
        }
      }
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      for (let i = 0; i < l.snow.length; i++) {
        const x = l.x + (i + 0.5) * l.step;
        const y = l.y - Math.min(14, l.snow[i]);
        const nextX = x + l.step / 2;
        const nextY =
          l.y - Math.min(14, (l.snow[i] + (l.snow[i + 1] || 0)) / 2);
        ctx.quadraticCurveTo(x, y, nextX, nextY);
      }
      ctx.lineTo(l.x + l.width, l.y);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, l.y - 14, 0, l.y);
      g.addColorStop(0, 'rgba(255,255,255,.95)');
      g.addColorStop(0.65, 'rgba(212,239,255,.85)');
      g.addColorStop(1, 'rgba(130,187,204,.35)');
      if (l.snow.some((v) => v > 0.15)) {
        ctx.fillStyle = g;
        ctx.fill();
      }
    }
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i],
        py = f.y;
      f.age += dt;
      f.vx += (gravity * 100 - f.vx * 0.7) * dt;
      f.vy = Math.min(f.fall ? 150 : 85, f.vy + dt * (f.fall ? 65 : 3));
      f.x += (f.vx + Math.sin(f.age * 1.6 + f.phase) * 12) * dt;
      f.y += f.vy * dt;
      if (pointer && now - pointer.t < 120) {
        const dx = f.x - pointer.x,
          dy = f.y - pointer.y,
          dist = Math.hypot(dx, dy);
        if (dist < 55 && dist > 1) f.vx += (dx / dist) * (55 - dist) * dt * 7;
      }
      let landed = false;
      for (const l of ledges) {
        if (f.x < l.x + 3 || f.x > l.x + l.width - 3) continue;
        const j = Math.min(
          l.snow.length - 1,
          Math.max(0, Math.floor((f.x - l.x) / l.step))
        );
        const top = l.y - l.snow[j];
        if (py + f.r <= top && f.y + f.r >= top && (!f.fall || f.age > 0.18)) {
          l.snow[j] = Math.min(15, l.snow[j] + f.r * 1.2);
          landed = true;
          break;
        }
      }
      if (landed || f.y > h + 15 || f.x < -40 || f.x > w + 40) {
        flakes.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.phase + f.age * f.spin);
      ctx.globalAlpha = f.fall ? 0.85 : 0.72;
      ctx.fillStyle = '#f4fbff';
      ctx.strokeStyle = '#e7f7ff';
      if (f.r > 2.1) {
        ctx.lineWidth = 0.7;
        for (let k = 0; k < 3; k++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(-f.r * 1.6, 0);
          ctx.lineTo(f.r * 1.6, 0);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    active = false;
    tilt = gravity = 0;
    cancelAnimationFrame(raf);
    canvas?.remove();
    canvas = null;
    flakes = [];
    ledges = [];
    root.classList.remove('holiday-physics');
  }
  function sync() {
    const on =
      root.classList.contains('christmas') &&
      !reduced.matches &&
      !document.hidden;
    if (!on) {
      if (active) stop();
      return;
    }
    if (active) return;
    active = true;
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000;';
    document.body.append(canvas);
    ctx = canvas.getContext('2d');
    if (!ctx) {
      stop();
      return;
    }
    root.classList.add('holiday-physics');
    resize();
    measure();
    for (let i = 0; i < 45; i++) spawn(rand(0, w), rand(-h * 0.3, 0));
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  const observer = new MutationObserver(sync);
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener(
    'resize',
    () => {
      if (active) resize();
    },
    { passive: true }
  );
  document.addEventListener('pointermove', brush, { passive: true });
  document.addEventListener('pointerdown', brush, { passive: true });
  sync();
})();
