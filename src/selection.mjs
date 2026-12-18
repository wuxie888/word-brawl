import { makeCels, sheetsFor, entranceSheets, paintCel, loadPaintings, celName } from './sprites.mjs';
import { impactDelay } from './battle-motion.mjs';
import { auraFor, floorBurst, blowTrail } from './battle-effects.mjs';

// The roster borrows actual in-match poses. The little entrance punch plays
// once per selection. Waiting in the menu does not loop the attack.
export function animateRoster(root, pair, since, changed, calm) {
  if (calm) return () => {};
  let disposed = false;
  let handle = 0;
  const cards = [...root.querySelectorAll('.hero-preview')];
  const paintings = loadPaintings(pair.flatMap((hero, side) =>
    side === changed ? sheetsFor(hero) : entranceSheets(hero)));
  const fighters = pair.map((hero,i) => ({
    hero, cels: makeCels(hero), aura: auraFor(hero), changed: changed === i,
    ctx: cards[i].querySelector('canvas').getContext('2d')
  }));
  function draw(now) {
    if (disposed || !root.isConnected) return;
    if (!document.hidden && !document.querySelector('.review-studio[open]')) {
      fighters.forEach((fighter, side) => {
        const card = cards[side];
        const { ctx, cels, hero, aura } = fighter;
        const w = card.clientWidth, h = card.clientHeight;
        if (!w || !h) return;
        const t = (now - since[side]);
        const pose = fighter.changed && t < 515 ? 'attack' : 'idle';
        const elapsed = pose === 'attack' ? 158 + t * .78 : Math.max(0,t - (fighter.changed ? 515 : 0));
        const name = celName({ pose, elapsed, combo:1 },hero,false);
        const cel = cels[name];
        const px = Math.min(2,window.devicePixelRatio || 1);
        const ww = Math.round(w*px), hh = Math.round(h*px);
        const resized = ctx.canvas.width !== ww || ctx.canvas.height !== hh;
        // Most guards hold for several ticks. Keep the painted cel until it
        // actually changes, but always animate the short entrance effects.
        if (!resized && pose === 'idle' && fighter.idleCel === cel) return;
        fighter.idleCel = pose === 'idle' ? cel : null;
        if (resized) {
          ctx.canvas.width=ww; ctx.canvas.height=hh;
          ctx.setTransform(ww/w,0,0,hh/h,0,0);
          ctx.imageSmoothingQuality='medium';
        }
        const unit = Math.min(.913*h,.809*w,w / cel.width);
        const age = elapsed - impactDelay.attack;
        const reach = Math.sin(Math.PI * Math.min(1,Math.max(0,(age + 98)/295)));
        const center = w * (pose === 'attack' ? .49 + .057 * reach : .502);
        const x = Math.max(cel.anchor * unit * cel.width,Math.min(center,w - (1-cel.anchor) * unit * cel.width));
        let y = h * .972;
        ctx.clearRect(0,0,w,h);
        if (pose === 'attack') {
          blowTrail(ctx,{x:x+unit*.58,y:y-unit*.63},1,unit,age,aura,false,0);
          floorBurst(ctx,x+unit*.256,y,unit,1,age+75,aura,.68);
          if (age>122 && age<218) y -= unit*.059*Math.sin((age-122)*Math.PI/96);
        }
        ctx.save();
        ctx.translate(x,y);
        paintCel(ctx, paintings.images, cel, unit);
        ctx.restore();
        card.classList.add('active');
      });
    }
    const starting = now - Math.max(...since) < 565;
    handle = setTimeout(() => draw(performance.now()), starting ? 32 : 81);
  }
  paintings.ready.then(() => {
    if (disposed) return;
    if (changed !== null) since[changed] = performance.now();
    draw(performance.now());
  }).catch(() => { /* The first pose is also available as a small WebP. */ });
  return () => { disposed = true; clearTimeout(handle); };
}
