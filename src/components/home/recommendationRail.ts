// 12월 15일 시안의 350 × 368 좌표계를 사용한다.
export async function garment(src: string) {
  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.src = src;
  await im.decode();
  const a = document.createElement('canvas'),
    r = Math.min(1, 520 / Math.max(im.width, im.height));
  a.width = Math.max(1, im.width * r);
  a.height = Math.max(1, im.height * r);
  const c = a.getContext('2d')!;
  c.drawImage(im, 0, 0, a.width, a.height);
  const px = c.getImageData(0, 0, a.width, a.height).data;
  let l = a.width,
    t = a.height,
    b = 0,
    h = 0;
  for (let i = 3; i < px.length; i += 4)
    if (px[i] > 52) {
      const p = i >> 2,
        x = p % a.width,
        y = Math.floor(p / a.width);
      l = Math.min(l, x);
      t = Math.min(t, y);
      b = Math.max(b, x);
      h = Math.max(h, y);
    }
  if (b <= l || h <= t) throw Error();
  const out = document.createElement('canvas');
  out.width = b - l + 1;
  out.height = h - t + 1;
  out.getContext('2d')!.drawImage(a, -l, -t);
  return out;
}

export function renderer(
  canvas: HTMLCanvasElement,
  clothes: HTMLCanvasElement[],
  looks: number[][],
) {
  const g = canvas.getContext('2d')!;
  const style = getComputedStyle(canvas);
  const token = (name: string) => style.getPropertyValue('--color-' + name).trim();
  const ink = token('black'),
    white = token('white'),
    gray = token('gray'),
    green = token('green'),
    pink = token('pink');
  const radius = parseFloat(style.getPropertyValue('--radius-codi')) || 10;
  const tint = (c: string, weight: number) =>
    'color-mix(in srgb, ' + c + ' ' + weight + '%, ' + white + ')';
  const shade = (weight: number) => 'color-mix(in srgb, ' + ink + ' ' + weight + '%, transparent)';
  function layout(n: number, k: number) {
    if (n === 1) return [0, 0, 90, 98, 0];
    if (n === 2)
      return [
        [-12, -19, 71, 65, -0.08],
        [14, 19, 62, 69, 0.06],
      ][k];
    if (n === 3)
      return [
        [-16, -20, 65, 65, -0.09],
        [20, 14, 49, 76, 0.07],
        [-24, 30, 48, 40, -0.11],
      ][k];
    // 실서비스에서는 겉옷과 소품까지 한 세트에 포함된다. 상하의를 중심에 둔다.
    if (n === 7)
      return [
        [-21, -26, 55, 51, -0.09],
        [21, -18, 49, 64, 0.07],
        [-19, 13, 53, 57, -0.06],
        [22, 37, 51, 31, 0.03],
        [24, 11, 42, 32, 0.08],
        [-26, 41, 36, 25, -0.12],
        [-1, -5, 25, 33, 0.13],
      ][k];
    const rows = Math.ceil(n / 2);
    return [k % 2 ? 24 : -24, (((k >> 1) + 0.5) * 106) / rows - 53, 45, 101 / rows, 0];
  }
  const clamp = (x: number) => Math.max(0, Math.min(1, x)),
    mix = (a: number, b: number, k: number) => a + (b - a) * k,
    smooth = (v: number) => {
      const x = clamp(v);
      return x * x * (3 - 2 * x);
    };
  function path(d: string, c: string | CanvasGradient, w?: number) {
    const q = new Path2D(d);
    if (w) {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke(q);
    } else {
      g.fillStyle = c;
      g.fill(q);
    }
  }
  function grad(x: number, y: number, u: number, v: number, cols: string[]) {
    const a = g.createLinearGradient(x, y, u, v);
    cols.forEach((c, i) => a.addColorStop(i / (cols.length - 1), c));
    return a;
  }
  function hanger(width: number) {
    const w = Math.min(194, width * 0.39);
    path('M 0 89 L0 58 C0 42 22 40 22 20 C22 -8 -19 -10 -20 18', tint(ink, 55), 6);
    path('M -1 89 L-1 58 C-1 41 20 40 20 19 C20 -7 -18 -9 -21 17', white, 2);
    g.save();
    g.scale(w / 195, 1);
    path(
      'M-193 149 Q-190 134 -155 124 L-25 78 Q0 65 25 78 L155 124 Q190 134 193 149 L187 162 L0 99 L-187 162 Z',
      grad(0, 74, 0, 161, [tint(ink, 56), gray, white, tint(ink, 50)]),
    );
    path('M-180 148 L180 148', gray, 6);
    g.restore();
  }
  function star(x: number, y: number, r: number, col: string) {
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    path('M0 -1 Q.08 -.08 .78 0 Q.08 .08 0 1 Q-.08 .08 -.78 0 Q-.08 -.08 0 -1', col);
    g.restore();
  }
  function size(im: HTMLCanvasElement, w: number, h: number) {
    const k = Math.min(w / im.width, h / im.height);
    return [im.width * k, im.height * k];
  }
  function draw(im: HTMLCanvasElement, x: number, y: number, w: number, h: number, angle = 0) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.drawImage(im, -w / 2, -h / 2, w, h);
    g.restore();
  }
  function rect(x: number, y: number, w: number, h: number, r: number, c: string | CanvasGradient) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = c;
    g.fill();
  }

  // 옷 수와 관계없이 800ms마다 마지막 옷이 도착한다. 마지막 이동과 결과 전환을 겹친다.
  const lookMs = 800;
  const flight = 0.18;
  const events = looks.map((items, i) => {
    const start = (i * lookMs) / 1000;
    const land = ((i + 1) * lookMs) / 1000;
    const stagger = items.length === 1 ? 0 : 0.3;
    const spin = lookMs / 1000 - flight - stagger;
    const beat = stagger / Math.max(1, items.length - 1);
    return { start, land, spin, beat, lead: i === 0 ? 4 : 3 };
  });
  const end = (looks.length * lookMs) / 1000;
  return function render(time: number, chosen: number, loading = false, phase = 0) {
    g.setTransform(2, 0, 0, 2, -40, -658);
    g.clearRect(20, 329, 350, 368);
    const n = clothes.length;
    let seq: number[] = [];
    const first: number[] = [];
    looks.forEach((items, i) => {
      let rest = Array.from({ length: n }, (_, k) => (k + i * 3) % n).filter(
        (k) => !items.includes(k),
      );
      // 대기가 끝난 순간의 맨 앞 옷과 이동 거리를 이어받는다.
      if (i === 0) rest = Array.from({ length: n }, (_, k) => (Math.floor(phase) + k) % n);
      for (let m = 0; m < events[i].lead; m++)
        seq.push(rest.length ? rest[m % rest.length] : m % n);
      first.push(seq.length);
      seq.push(...items);
    });
    const t = loading ? 0 : Math.min(end, Math.max(0, time)),
      finish = smooth(1 - (end - t) / flight);
    const j = events.filter((e) => t >= e.start).length - 1,
      ev = events[j],
      tau = t - ev.start,
      u = clamp(tau / ev.spin);
    const remaining = ev.lead - (phase % 1);
    let pos =
      j === 0
        ? first[j] - remaining * (1 - u) ** ((15 * ev.spin) / remaining)
        : first[j] - ev.lead * (1 - u) ** 1.55;
    for (let k = 0; k < looks[j].length; k++)
      pos += smooth((tau - ev.spin - k * ev.beat) / (ev.beat || flight));
    if (loading) {
      pos = phase;
      seq = clothes.map((_, i) => i);
    }
    const removed = new Set();
    events.forEach((e, i) =>
      looks[i].forEach((_, k) => {
        if (t >= e.start + e.spin + e.beat * k) removed.add(first[i] + k);
      }),
    );
    g.save();
    rect(
      20,
      329,
      229,
      368,
      radius,
      grad(20, 329, 270, 699, [tint(pink, 26), tint(gray, 8), tint(green, 29)]),
    );
    g.clip();
    g.globalAlpha = 1 - finish;
    g.save();
    g.translate(-32 * finish, 0);
    path('M-20 301 L278 470', gray, 4);
    path('M-20 300 L278 469', white, 2);
    for (let i = Math.floor(pos) + Math.min(7, n); i >= Math.floor(pos); i--) {
      if (removed.has(i)) continue;
      const q = i - pos,
        k = 1 / (1 + q * 0.21),
        x = 89 + (1 - k) * 202,
        y = 301 + (x + 20) * 0.567;
      const im = clothes[seq[i % seq.length]],
        [w, h] = size(im, 152, 180);
      g.save();
      g.globalAlpha *= smooth(1 + q * 1.7) * clamp(Math.min(7, n) - q);
      g.translate(x, y);
      g.scale(k, k);
      g.rotate(-0.035 * (1 - u) + Math.sin(q * 1.7) * 0.018);
      g.save();
      g.scale(0.29, 0.29);
      hanger(w / 0.29);
      g.restore();
      g.shadowColor = shade(16);
      g.shadowBlur = 12;
      g.shadowOffsetX = 4;
      g.shadowOffsetY = 6;
      draw(im, 0, 29 + h / 2, w, h);
      g.restore();
    }
    g.restore();
    g.textAlign = 'center';

    g.restore();
    function coll(i: number, cx: number, cy: number, k: number, alpha: number) {
      const group = looks[i];
      g.save();
      g.globalAlpha *= alpha;
      g.translate(cx, cy);
      g.scale(k, k);
      for (let j = 0; j < group.length; j++) {
        const [x, y, w, h, a] = layout(group.length, j);
        const im = clothes[group[j]],
          [fw, fh] = size(im, w, h);
        g.shadowColor = shade(10);
        g.shadowBlur = 5 * k;
        g.shadowOffsetY = 2 * k;
        draw(im, x, y, fw, fh, a);
      }
      g.restore();
    }

    for (let i = 0; i < 3; i++) {
      const dy = 387 + 126 * i,
        e = events[i],
        ti = e ? t - e.land : -1;
      const pop = ti >= 0 ? Math.exp(-ti * 12) * Math.sin(ti * 29) : 0,
        K = 1 + 0.085 * pop;
      g.save();
      g.translate(316, dy);
      g.scale(K, K);
      rect(
        -54,
        -58,
        108,
        116,
        radius,
        e && t >= e.start + e.spin + flight * 0.6
          ? [tint(green, 36), tint(pink, 35), tint(gray, 17)][i]
          : tint(gray, 12),
      );
      if (i === chosen && finish > 0.5) {
        g.strokeStyle = ink;
        g.lineWidth = 1.6;
        g.stroke();
      }
      g.restore();
      if (!e) continue;
      if (t >= end) {
        coll(i, 316, dy, 1, 1);
        continue;
      }
      looks[i].forEach((id, k) => {
        const age = t - e.start - e.spin - k * e.beat;
        if (age < 0) return;
        const im = clothes[id],
          v = smooth(age / flight),
          impact = age - flight;
        const [dx, dy0, w, h, angle] = layout(looks[i].length, k);
        const [fw, fh] = size(im, w, h),
          [ow, oh] = size(im, 152, 180);
        const bounce =
          impact >= 0
            ? 1 + 0.27 * Math.exp(-impact * 14) * Math.sin(impact * 34)
            : 1 + 0.055 * Math.sin(v * Math.PI);
        const x = mix(89, 316 + K * dx, v),
          y = mix(392 + oh * 0.5, dy + dy0 * K, v) - 34 * Math.sin(v * Math.PI);
        g.save();
        g.shadowColor = shade(20);
        g.shadowBlur = 9 - 5 * v;
        g.shadowOffsetY = 3;
        draw(
          im,
          x,
          y,
          mix(ow, fw * K, v) * bounce,
          mix(oh, fh * K, v) * bounce,
          angle * v + 0.08 * Math.sin(v * Math.PI),
        );
        g.restore();
        if (impact >= 0 && impact < 0.2)
          star(x + fw * 0.39, y - fh * 0.36, 7 * Math.sin((impact / 0.2) * Math.PI), green);
      });
      if (ti >= 0 && ti < 0.26)
        for (const z of [-1, 1])
          star(
            316 + z * (42 + (10 * ti) / 0.26),
            dy - z * (45 + (9 * ti) / 0.26),
            9 * Math.sin((Math.PI * ti) / 0.26),
            pink,
          );
    }
    if (finish > 0) coll(chosen, 134, 509, 2.08 * (0.92 + 0.08 * finish), finish);

    return t >= end;
  };
}
