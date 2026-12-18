import { closeup } from './art.mjs';

// Effects are sampled from time, never advanced a frame at a time. A busy
// browser, a pause and a high-refresh display all see the same contact poses.
export const tau = Math.PI * 2;
export const clamp = t => Math.min(1, Math.max(0, t));
export const easeOut = t => 1 - (1 - clamp(t)) ** 3;
export const interpolate = (a, b, t) => a + (b - a) * t;
export const noise = seed => {
  const x = Math.sin(seed * 79.132 + 34.17) * 4351.712;
  return x - Math.floor(x);
};
const palettes = {
  forge: ['#ff4211', '#ffab10', '#fff79b'],
  spark: ['#1160ff', '#00efff', '#dbffff'],
  wave: ['#1446ff', '#12bafa', '#a1ffe1'],
  stone: ['#cb3914', '#ffb722', '#fffa90'],
  wing: ['#791ef7', '#f263ff', '#ffe1ff'],
  race: ['#008d8b', '#4dff91', '#fcffb8']
};
const byTeam = { 港口队: 'forge', 跑道队: 'race', 海湾队: 'wave', 天台队: 'wing', 机修队: 'stone' };
export function auraFor(hero) {
  const id = hero.id === 'spring' ? 'spark' : hero.id === 'drift' ? 'wave' : byTeam[hero.team];
  return { id, colors: palettes[id], cold: ['wave', 'spark', 'race'].includes(id), style: hero.style };
}

export function polygon(ctx, points, fill) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}

export function light(ctx, x, y, size, color, opacity) {
  if (size <= 0 || opacity <= 0) return;
  ctx.save();
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
  gradient.addColorStop(0, color);
  gradient.addColorStop(.32, color + '8f');
  gradient.addColorStop(1, color + '00');
  ctx.fillStyle = gradient;
  ctx.globalAlpha *= clamp(opacity);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillRect(x - size, y - size, size * 2, size * 2);
  ctx.restore();
}

function streak(ctx, x, y, dx, dy, width, color) {
  const len = Math.hypot(dx, dy) || 1;
  const u = -dy / len * width, v = dx / len * width;
  polygon(ctx, [x - u, y - v, x + dx, y + dy, x + u, y + v, x - dx * .14, y - dy * .14], color);
}

// Each stage has two depth planes, with the nearer particles moving faster.
export function atmosphere(ctx, stage, w, h, ms, front) {
  const snow = stage === 'shrine';
  const rain = stage === 'tunnel';
  const count = rain ? 96 : snow ? 44 : 38;
  const rate = (front ? 1.9 : 1) * (rain ? .00084 : .000113);
  const time = ms * rate;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const speed = .48 + noise(i * 2.1);
    const seed = i + (front ? 202 : 101);
    const t = (time * speed + noise(seed)) % 1;
    const x = (noise(seed + 12) + .19 * t + (rain ? 0 : Math.cos(i + t * 5) * .038)) % 1 * w;
    const y = (snow || rain ? t : 1 - t) * h;
    const r = Math.max(.65, h / 420 * speed * (front ? 2.25 : 1.26));
    ctx.globalAlpha = Math.min(.85, Math.sin(Math.PI * t) * (front ? .7 : .85));
    if (rain) {
      ctx.globalAlpha *= front ? .27 : .52;
      streak(ctx, x, y, -r * 1.8, -r * 8, r * .18, '#96ddff');
    } else if (snow) {
      ctx.fillStyle = i % 3 ? '#ffd7f0' : '#f9ffff';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.65, r * (.26 + .5 * Math.abs(Math.cos(12 * t))), t * 14 + i, 0, tau);
      ctx.fill();
    } else {
      streak(ctx, x, y, -r * 1.3, r * 1.62, r * .55, i % 3 === 1 ? '#ff7c15' : '#ffe48e');
    }
  }
  if (!front && rain) {
    const x = ((ms / 1850) % 1 * 1.5 - .25) * w;
    light(ctx, x, .565 * h, h * .14, '#59bcff', .65);
    streak(ctx, x, .56 * h, -w * .24, 0, .003 * h, '#a7e7ff');
  }
  ctx.restore();
}

export function floorBurst(ctx, x, y, size, dir, age, aura, force = 1) {
  const t = age / 345;
  if (t < 0 || t >= 1) return;
  const k = easeOut(t);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * size * force, size * force);
  ctx.globalAlpha *= (1 - t) ** 1.42;
  for (let i = 0; i < 9; i++) {
    const distance = (i % 4 ? -1 : 1) * (.09 + .48 * noise(i)) * k;
    const height = (.008 + .12 * noise(i + 7)) * Math.sin(t * 2.55);
    const s = (.018 + .044 * noise(i + 3)) * Math.sin((.06 + .94 * t) * Math.PI);
    const u = distance, v = -height;
    // Short dry brush marks follow the sole. The splinters fall back down.
    const l = Math.sign(distance || 1) * s;
    polygon(ctx, [u - l,v + s/2,u + l * .2,v - .58*s,u + l * 2.2,v - .87*s,
      u + l * .9,v - .17*s,u + 1.4*l,v,u,v + .24*s], i % 2 ? '#c98c69' : '#ffebc9');
    streak(ctx, u, v, distance * .4, -height * .34, .005, aura.colors[2]);
    if (i % 3) polygon(ctx, [u, v * 1.55, u + .62 * l, v * 1.55 - s, u + l, v * 1.55 - s * .18], '#322335');
  }
  streak(ctx, -.09 * k, -.012, -.46 * k, -.009, .015 * (1 - t), '#fff7be');
  streak(ctx, 0, -.015, .36 * k, 0, .014 * (1 - t), aura.colors[1]);
  ctx.restore();
}

function arcBrush(ctx, x, y, rx, ry, start, span, weight, color) {
  const points = [];
  for (let s = 0; s <= 24; s++) {
    const a = start + span * s / 24;
    points.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
  }
  for (let s = 23; s >= 0; s--) {
    const a = start + span * s / 24;
    const thickness = Math.sin(Math.PI * s / 24) * weight;
    points.push(x + Math.cos(a) * (rx - thickness), y + Math.sin(a) * (ry - thickness));
  }
  polygon(ctx, points, color);
}

function lightning(ctx, x, y, dx, dy, seed, thickness, color) {
  const len = Math.hypot(dx, dy) || 1;
  let lastX = x, lastY = y;
  for (let n = 1; n <= 10; n++) {
    const p = n / 10;
    const f = (noise(seed + n) - .5) * .24 * Math.sin(p * Math.PI);
    const u = x + p * dx - f * dy, v = y + p * dy + f * dx;
    const r = thickness * (1.26 - p);
    const ax = dy / len * r, ay = -dx / len * r;
    polygon(ctx, [lastX + ax, lastY + ay, u + ax, v + ay, u - ax, v - ay, lastX - ax, lastY - ay], color);
    if (n % 4 === 0) streak(ctx, u, v, .165 * (dx - dy), .165 * (dy + dx), r * .62, '#ebffff');
    lastX = u; lastY = v;
  }
}

export function chargeArt(ctx, x, y, size, time, aura, power, dir) {
  const [dark, mid, bright] = aura.colors;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * size, size);
  ctx.globalAlpha *= power;
  light(ctx, 0, -.39, .73, mid, .24);
  for (let i = 0; i < 3; i++) {
    const t = (time / 665 + i / 3) % 1;
    const r = .32 + t * .38;
    arcBrush(ctx, 0, -.027, r, .024 + r * .12, time * .007 + i, 4.58, .035 * (1 - t), i ? mid : bright);
  }
  for (let i = 0; i < 14; i++) {
    const t = (time / (400 + noise(i) * 300) + noise(i + 10)) % 1;
    const r = (i % 2 ? 1 : -1) * (.22 + .32 * noise(i + 6));
    const y = -t * (.43 + noise(i + 1) * .57);
    const x = r - .07 * Math.sin(i + t * 9) + t * .09;
    ctx.globalAlpha = power * Math.sin(t * Math.PI);
    if (aura.id === 'spark' && i % 3 === 1) lightning(ctx, x, y, -.07, -.297, i * 23 + Math.floor(time / 60), .008, bright);
    else streak(ctx, x, y, -.055, .13 + .1 * noise(7 + i), .005 + .014 * noise(i), i % 3 ? mid : bright);
  }
  light(ctx, .045, -.158, .55, dark, .4);
  ctx.restore();
}

export function blowTrail(ctx, point, dir, size, age, aura, heavy, variant) {
  const start = heavy ? -160 : -68;
  const t = (age - start) / (heavy ? 428 : 237);
  if (t <= 0 || t >= 1) return;
  const [dark, mid, bright] = aura.colors;
  const take = easeOut((age - start) / -start);
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(dir * size * (heavy ? 1.28 : 1), size * (heavy ? 1.28 : 1));
  ctx.globalAlpha = Math.min(.94, t * 4.7, (1 - t) * 1.65);
  ctx.translate(-.69 * (1 - take), .11 * (1 - take));
  const electric = aura.id === 'spark';
  if (aura.style === 'slam' && heavy) {
    for (let i = 0; i < 12; i++) {
      const a = (noise(i + 6) - .5) * .38;
      streak(ctx, a, 0, -.1 + a * .38, -.63 - noise(i) * .55, .023, [bright,mid,dark][i%3]);
    }
  } else if (aura.style === 'kick' || aura.style === 'sweep' || variant === 2 && !heavy) {
    const reverse = variant === 1 && !heavy;
    ctx.scale(1, reverse ? -1 : 1);
    const a = 1.32 - take * 1.65 - .58 * t;
    for (let i = 0; i < 5; i++) {
      arcBrush(ctx, -.47, .046, .56 + i * .022, .512 + i * .028, a - .04 * i, (2.53 + i * .44) * take,
        [.127,.083,.043,.018,.008][i] * (1 - .42 * t), [dark, mid, '#ffffff', bright, mid][i]);
    }
  } else {
    for (let i = 0; i < 15; i++) {
      const y = (noise(i + 21) - .5) * (heavy ? .505 : .315);
      const offset = (noise(i + 8) - .5) * .12;
      const len = .15 + (.54 + 1.05 * noise(i)) * take;
      streak(ctx, offset - .117, y, -len, .54 * y, .008 + noise(i + 10) * .026, [dark, mid, bright][i % 3]);
    }
    streak(ctx, -.154, 0, -1.22, 0, .026, '#ffffff');
  }
  if (electric || heavy && aura.cold) {
    for (let i = 0; i < 4; i++) {
      lightning(ctx, 0, 0, -.61 - .69 * noise(i), .38 * Math.sin(i * 9.21 + t * 7),
        i * 27 + Math.floor(t * 12), i % 2 ? .011 : .006, i % 2 ? mid : '#ffffff');
    }
  }
  light(ctx, -.09, 0, .56, mid, .5);
  ctx.restore();
}

// Speed lines point into the actual impact, even right after a knockback.
export function focusLines(ctx, width, height, x, y, amount, ms, colors) {
  ctx.save();
  ctx.globalAlpha = clamp(amount) * .6;
  const R = Math.hypot(width, height);
  for (let i = 0; i < 105; i++) {
    const a = tau * noise(i * 1.33);
    const distance = height * (.23 + ((noise(i + 4) * 1.8 - ms * .0014 % 1 + 1) % 1) * .84);
    const w = height * (.001 + .009 * noise(i));
    const c = Math.cos(a), s = Math.sin(a);
    polygon(ctx, [x + c * R - w * s, y + s * R + w * c, x + c * distance, y + s * distance,
      x + c * R + w * s, y + s * R - w * c], i % 4 === 0 ? colors[2] : i % 3 ? '#05051a' : colors[1]);
  }
  ctx.restore();
}

// Motion Anything Click Spark (Apache-2.0) radial vectors adapted to the
// in-game clock, with ballistic falloff and a finite burst per impact.
function sparks(ctx, seed, t, count, palette) {
  const k = easeOut(t);
  for (let i = 0; i < count; i++) {
    const a = i / count * tau + noise(seed + i) * .35;
    const travel = (.25 + noise(i + 400) * .89) * k;
    const dx = Math.cos(a) * travel;
    const dy = Math.sin(a) * travel * .82 + t * t * .38;
    const trail = (.1 + noise(i) * .26) * (1 - t);
    streak(ctx, dx, dy, -trail * Math.cos(a), -trail * Math.sin(a), (.005 + .012 * noise(i + 67)) * (1 - t), palette[i % 3]);
  }
}

// Draw the large energy shapes behind both silhouettes. Their origin stays
// fixed at the point of impact even after the defender leaves the ground.
export function shockwave(ctx, impact, event, age, x, y, unit, floor) {
  const { aura, heavy, shield, dir } = event;
  const t = age / (heavy ? 670 : 227);
  if (t < 0 || t >= 1 || shield) return;
  const { colors: [dark, mid, bright], id, style, cold } = aura;
  const k = easeOut(t);
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(dir * unit, unit);
  ctx.globalAlpha = clamp((1 - t) * 1.54);
  const ground = (floor - y) / unit;
  if (heavy) {
    light(ctx,.24,0,1.37,mid,(1-t) * .74);
    if (id === 'spark') {
      for (let i = 0; i < 4; i++) {
        const branch = Math.floor(age / 52) + 123 * i;
        const dx = -.82 - noise(i + 4) * 1.45;
        const dy = -1.22 - noise(i * 19);
        lightning(ctx,.07,0,dx,dy,branch,.066 * (1 - k),dark);
        lightning(ctx,.07,0,dx,dy,branch,.032 * (1 - t),mid);
        lightning(ctx,.07,0,dx,dy,branch,.011 * (1 - t),'#ffffff');
      }
      for (let i = 0; i < 3; i++) {
        lightning(ctx,0,ground,.46 + k * (1.9 - i / 3),-.08 * i, Math.floor(age/83) + i * 11,
          .01 * (1 - t),i % 2 ? mid : bright);
      }
    } else if (id === 'forge') {
      // The gauntlet drives a jet along the ground. Hot edges break up
      // into embers as the flame front reaches the back of the platform.
      for (let i = 0; i < 25; i++) {
        const u = .018 + noise(i * 17 + 2) * (k * 2.26 + .1);
        const v = ground - .015 + noise(i + 7) * .074;
        const span = .19 * (.31 + noise(i));
        const h = (.32 + noise(i + 80) * .73) * Math.sin(Math.PI * clamp(t * 1.26)) * (1.28 - .29 * u);
        const tilt = .19 * h + .48 * h * noise(i);
        polygon(ctx,[u-span,v,u - .31*span,v - h*.29, u+tilt*.34,v-h*.73,
          u+tilt*.3,v-h*.48,u+tilt,v-h,u+tilt*.6,v-h*.22,u+span,v],i % 3 ? dark : '#ff7411');
        streak(ctx,u,v,tilt*.54,-h*.7,span*.77,i%3?mid:bright);
      }
      for (let i = 0; i < 15; i++) {
        const u = noise(i + 21) * k * 2.56, v = ground - noise(i+75) * k * 1.69;
        streak(ctx,u,v,-.07,-.09,.015,i%2?mid:bright);
      }
    } else if (id === 'wave' || style === 'sweep') {
      for (let i = 0; i < 8; i++) {
        const radius = .12 + k * (1.84 - i * .126);
        arcBrush(ctx,.18,ground * .77,radius,.25 + radius * .3,i + t * 4.8,3.98,(1-t)*.087,aura.colors[i%3]);
      }
    } else if (id === 'wing') {
      for (let i = 0; i < 18; i++) {
        const u = k * (.5 + noise(63+i) * 1.56);
        const v = (.45 - noise(22+i)) * k * 2.35 + t * t * .5;
        const a = i * 2 + t * 4.57;
        arcBrush(ctx,u,v,.18,.083,a,3.5,.047,i % 3 ? mid : bright);
      }
    } else {
      for (let i = 0; i < 14; i++) {
        const dx = .26 + .62 * noise(i + 8);
        const dy = (noise(i + 21) - .54) * .92;
        streak(ctx,dx*k*1.71,dy*k,dx,dy,.03*(1-t),aura.colors[i%3]);
      }
    }
    if (style === 'slam' || id === 'stone') {
      for (let i = 0; i < 21; i++) {
        const u = (noise(i + 5) - .31) * k * 2.8;
        const v = ground - Math.sin(Math.PI * t) * (.34 + noise(i + 30) * .872);
        const r = (.02 + noise(i) * .1) * (1 - t);
        polygon(ctx,[u-r,v,u-.5*r,v-1.2*r,u+r,v-.57*r,u+.7*r,v+r], '#2a162b');
        polygon(ctx,[u-r,v,u-.5*r,v-1.2*r,u+.42*r,v-.77*r],mid);
      }
    }
    for (let i=0;i<3;i++) {
      const width = .24 + k * (2.25 - .34*i);
      arcBrush(ctx,0,ground,width,width * .077, i*2.9, 4.66,.035*(1-t),i===2?bright:mid);
    }
  }
  const ageFactor = heavy ? clamp(age/365) : t;
  const scale = (heavy ? 1.44 : .86) * (.41 + easeOut(ageFactor * 2.1) * .71);
  ctx.translate(heavy ? k * .294 : .04,0);
  ctx.rotate((heavy ? ageFactor * 1.64 : t * .21) * (cold ? -1 : 1));
  ctx.globalAlpha = clamp((1 - ageFactor) * 1.7);
  ctx.drawImage(impact, cold ? 628 : 1, heavy ? 606 : 1, 623, heavy ? 642 : 596, -scale/2,-scale/2,scale,scale);
  ctx.restore();
}

export function detonate(ctx, impact, event, age, x, y, unit, reduced) {
  const { aura, heavy, shield, variant, dir } = event;
  const t = age / (heavy ? 590 : 401);
  if (t < 0 || t > 1) return;
  const duration = heavy ? 349 : 218;
  const f = clamp(age / duration);
  const power = shield ? .88 : heavy ? 1.29 : 1 + .11 * variant;
  const palette = shield ? ['#457dff','#7efbff','#ffffff'] : aura.colors;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(dir * unit * power, unit * power);
  if (!reduced) {
    const r = .14 + easeOut(f) * .69;
    ctx.globalAlpha = (1 - f) ** .77;
    if (shield) {
      ctx.lineWidth = .031 * (1 - f);
      ctx.strokeStyle = '#a0ffff';
      ctx.beginPath(); ctx.ellipse(.03,0,.16,r * .92,-.04,0,tau);ctx.stroke();
      for (let i = 0; i < 11; i++) {
        const dx = (noise(i) - .5) * r, dy = (noise(i + 234) - .5) * r * 1.55;
        polygon(ctx, [dx,dy,dx - .05,dy + .06,dx + .014,dy + .13], palette[i % 3]);
      }
    } else {
      const axis = heavy ? .54 : .33;
      arcBrush(ctx, 0, 0, r * axis, r, -1.6 + f, 4.7, .036 * (1 - f), palette[1]);
      arcBrush(ctx, 0, 0, r * axis * 1.23, r, .72 + f, 3.6, .019 * (1 - f), palette[2]);
      for (let n = 0; n < (heavy ? 13 : 6); n++) {
        const a = noise(n + 70) * 4.6 - 2.3;
        const dx = r * Math.cos(a), dy = r * Math.sin(a);
        if (heavy && aura.cold) lightning(ctx, 0, 0, dx * 1.67, dy, n + Math.floor(f * 8), .012, palette[n % 3]);
        else streak(ctx, dx * .19, dy * .19, dx * 1.25, dy, .009 + noise(n + 3) * .022, palette[n % 3]);
      }
    }
    ctx.globalAlpha = clamp((1 - t) * 1.7);
    sparks(ctx, event.at, t, heavy ? 45 : 22, palette);
    light(ctx, 0, 0, .51, palette[1], .35 * (1 - f));
  }
  if (f < 1) {
    const s = reduced ? .38 : (heavy ? .474 : .49) * (.6 + easeOut(f * 4.1) * .44);
    const cold = shield || aura.cold;
    const sx = cold ? 628 : 1;
    ctx.save();
    ctx.globalAlpha = reduced ? .72 * (1 - f) : (1 - f) ** 1.42;
    if (!reduced) ctx.rotate((heavy ? f * 1.56 : f * .21) * (cold ? -1 : 1));
    ctx.drawImage(impact, sx, 1, 623, 596, -s / 2, -s / 2, s, s);
    ctx.restore();
    if (!reduced) {
      light(ctx, 0, 0, .178, '#fffbd3', .56 * (1 - f));
      streak(ctx, 0, 0, (.67 + .36 * f), -.072, .016 * (1 - f), '#ffffff');
      streak(ctx, 0, 0, -(.67 + .36 * f), .072, .016 * (1 - f), '#ffffff');
    }
  }
  ctx.restore();
}

export function inkText(ctx, text, x, y, fontSize, fill, maxWidth, rotation = 0, align = 'center') {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rotation);
  ctx.transform(1, 0, -.145, 1, 0, 0);
  ctx.font = '1000 ' + fontSize + 'px "Arial Black", Impact, "PingFang SC", "Microsoft Yahei", system-ui, sans-serif';
  ctx.lineJoin = 'round';
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = fontSize * .184;
  ctx.strokeStyle = '#060816';
  ctx.strokeText(text, 0, fontSize * .04, maxWidth);
  ctx.strokeText(text, 0, 0, maxWidth);
  ctx.strokeStyle = fill;
  ctx.lineWidth = fontSize * .027;
  ctx.strokeText(text, 0, 0, maxWidth);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0, maxWidth);
  ctx.restore();
}

export function cutIn(ctx, images, hero, side, aura, w, h, age, both, reduced) {
  const life = age / 492;
  if (life < 0 || life > 1) return;
  const dir = side ? -1 : 1;
  const enter = reduced ? 1 : easeOut(life / .16);
  const leave = reduced ? 0 : clamp((life - .79) / .21) ** 2;
  const width = w * (both ? .55 : .846);
  const tall = Math.min(h * .415, width * .486);
  const offsetY = h * (both ? .501 : .486);
  const [dark, mid, bright] = aura.colors;
  ctx.save();
  ctx.translate((side ? w : 0) - dir * width * (1 - enter - leave), offsetY);
  ctx.scale(dir, 1);
  ctx.transform(1, -.056, 0, 1, 0, 0);
  const ribbon = pad => [-.1 * w,-tall / 2 - pad, width,-tall / 2 - pad, width * .916,-.18*tall,
    width * .975,-.24*tall, width * .853,.39*tall, width * .904,.366*tall, width * .858,.5*tall + pad, -.1*w,.5*tall + pad];
  polygon(ctx, ribbon(tall * .075), '#090611');
  polygon(ctx, ribbon(tall * .027), mid);
  ctx.save();
  polygon(ctx, ribbon(0)); ctx.clip();
  const g = ctx.createLinearGradient(0,0,width,0);
  g.addColorStop(0, '#040619'); g.addColorStop(.5,dark); g.addColorStop(1,mid);
  ctx.fillStyle = g; ctx.fillRect(0, -tall / 2, width, tall);
  {
    const face = closeup(hero);
    ctx.save();
    const img = images[face.sheet];
    const sourceH = face.height * img.height;
    const ratio = img.width / sourceH;
    const dh = Math.max(tall * 1.013, width * .956 / ratio);
    const dw = dh * ratio;
    ctx.translate(width * (both ? .33 : .306) + (reduced ? 0 : width * (life - .5) * .072), 0);
    if (face.mirrored) ctx.scale(-1, 1);
    ctx.drawImage(img, 0, face.top * img.height, img.width, sourceH, -face.center*dw, -.5*dh, dw, dh);
    ctx.restore();
    const swash = ctx.createLinearGradient(width * .436,0,width * .648,0);
    swash.addColorStop(0,'#080b1800'); swash.addColorStop(1,'#050718');
    ctx.fillStyle = swash;
    ctx.fillRect(width * .436, -tall * .5, width * .62, tall);
    for (let i = 0; i < 12; i++) {
      const y = (noise(i + 9) - .5) * tall;
      streak(ctx,width * .875,y,-width * (.108 + noise(i) * .27),tall * .033,.009 * tall, i % 2 ? mid : dark);
    }
  }
  for (let i = 0; i < 22; i++) {
    const y = (noise(i * 2 + 52) > .5 ? -1 : 1) * (noise(i + 11) * .17 + .35) * tall;
    const x = (noise(i + 2) + (reduced ? 0 : life * .65)) % 1 * width;
    streak(ctx, x, y, -noise(i + 31) * width * .51, 0, .012 * tall, i % 2 ? bright : '#111427');
  }
  ctx.restore();
  const shift = width * (both ? .54 : .675);
  ctx.translate(shift,tall * (both ? .365 : .13));
  ctx.scale(dir,1);
  if (hero.featured) {
    const max = width * (both ? .787 : .556);
    const w = Math.min(max, tall * 3.16) * (reduced ? 1 : 1.03 - life * .068);
    const height = w * .244;
    ctx.rotate(-.044 * dir);
    ctx.drawImage(images.ultimates, 0, hero.id === 'spring' ? 462 : 0, 1817, hero.id === 'spring' ? 404 : 455,
      -w / 2, -height / 2, w, height);
  } else {
    inkText(ctx, hero.move, 0, 0, Math.min(tall * .42, w * .066), '#fffce3', width * (both ? .74 : .49), -.03 * dir);
  }
  ctx.restore();
}
