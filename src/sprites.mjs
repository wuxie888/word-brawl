import { transfer } from './delivery.mjs';
import { heroes, art, stages } from './art.mjs';
import { atlasRects, cellExclusions } from './atlases.mjs';
import { coreFrames, specialFrames, stanceFrames, squadFrames, attackVariant, fighterFrame } from './battle-motion.mjs';

// Floor pivot (fraction of each cel's width) and cel height in standing units.
// The weight is between the shoes, not at the centre of the tail or scarf.
const registration = {
  ember: [
    [.51,1],[.54,1.035],[.48,.793],[.50,.86],[.50,.98],[.50,.88],
    [.53,.95],[.439,.95],[.47,1.083],[.444,.9],[.51,1],[.59,1.01],
    [.54,1.02],[.5,.97],[.52,.863],[.431,.95],[.50,.951],[.525,.98],
    [.52,.82],[.5,.985],[.51,.857],[.50,.56],[.55,.864],[.53,1.123],
    [.522,.988],[.558,1.061],[.504,.971],[.533,1.009],
    [.5,.995],[.51,.954],[.55,.993],[.546,1.014],
    [.504,1.017],[.504,.959],[.492,1.016],[.541,1.066]
  ],
  spring: [
    [.51,1],[.53,.976],[.416,.721],[.50,.863],[.495,1],[.478,.816],
    [.51,1.01],[.332,1.014],[.5,.952],[.335,.74],[.50,.969],[.54,.945],
    [.45,1],[.56,.805],[.526,1],[.367,.729],[.515,.974],[.464,.975],
    [.546,.80],[.52,1.002],[.50,.73],[.50,.37],[.50,.74],[.536,1.03],
    [.521,.995],[.553,1.033],[.557,.976],[.567,1.002],
    [.5,.99],[.49,.953],[.60,.993],[.583,.999],
    [.533,.968],[.542,.899],[.488,1.002],[.533,1.045]
  ]
};
const shared = {
  'guard-high': 'guard-low', block: 'guard-low', run: 'step-drive',
  'step-brake': 'step-load', 'step-reset': 'step-drive', recover: 'guard-low',
  'special-charge': 'guard-low', coil: 'windup', 'special-launch': 'step-drive',
  'special-follow': 'contact', dive: 'step-drive', landing: 'step-load', knee: 'step-load',
  rise: 'special-impact', low: 'contact', knockback: 'stagger', win: 'guard-low',
  brace: 'guard-low', breathe: 'guard-low', sink: 'step-load', 'tight-guard': 'guard-low',
  'lead-knee': 'step-drive', 'heel-strike': 'step-drive', 'trail-foot': 'step-load',
  'set-feet': 'guard-low', hop: 'step-drive', slip: 'stagger', jab: 'contact', proud: 'guard-low'
};

export function sheetsFor(hero) {
  if (hero.featured) return [hero.id + '-core', hero.id + '-special', hero.id + '-stance'];
  const slot = heroes.findIndex(h => h.id === hero.id);
  return ['squad-' + (slot - slot % 2)];
}

// Only the featured fighters have separate sheets for recovery and supers.
export function entranceSheets(hero) {
  return sheetsFor(hero).filter(name => !name.endsWith('-special'));
}

export function makeCels(hero) {
  const detailed = !!hero.featured;
  const offset = heroes.findIndex(h => h.id === hero.id) % 2 * 8;
  const cels = {};
  for (const [part, sheet] of sheetsFor(hero).entries()) {
    const rects = atlasRects[sheet];
    const names = detailed ? [coreFrames, specialFrames, stanceFrames][part] : squadFrames;
    const natural = detailed ? 1 : rects[offset][3];
    names.forEach((pose, index) => {
      const key = index + (detailed ? 0 : offset);
      const box = rects[key];
      const exclude = cellExclusions[sheet]?.[key];
      const kick = hero.style === 'kick';
      const pivot = [.5, .488, .50, .497, kick ? .322 : .413, kick ? .355 : .43, .565, .5][index];
      const [anchor, height] = detailed ? registration[hero.id][index + 12 * part]
        : [pivot, Math.min(1.115, Math.max(index === 7 ? .36 : .65, box[3] / natural))];
      cels[pose] = { sheet, box, anchor, height, width: height * box[2] / box[3], exclude };
    });
  }
  for (const [pose, fallback] of Object.entries(shared)) cels[pose] ??= cels[fallback];
  if (detailed) cels.recover = cels.block;
  return cels;
}

export function celName(body, hero, reduced) {
  if (!reduced && body.pose === 'win' && body.elapsed < 104 && body.finish?.striking) {
    return fighterFrame(body.finish.striking, body.finish.elapsed, hero.featured === true, false, hero.id,
      attackVariant(body.finish.combo), hero.style);
  }
  return fighterFrame(body.pose, body.elapsed, hero.featured === true, reduced, hero.id, attackVariant(body.combo), hero.style);
}

// A bounded cache allows the selection, preview and match screens to share
// their selected sheets without retaining the entire roster in decoded form.
const recentlyUsed = new Map();
function painting(key, priority) {
  let ready = recentlyUsed.get(key);
  if (!ready) {
    const file = key + '.webp';
    const url = art(file);
    // Stages are also CSS backgrounds. Keep the browser's shared request.
    const source = stages.some(stage => stage.id === key) ? Promise.resolve(url) : transfer(file, url, priority);
    ready = source.then(src => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = async () => {
        await img.decode?.().catch(() => {});
        resolve(img);
      };
      img.onerror = () => reject(new Error('无法读取 ' + key));
      img.fetchPriority = priority;
      img.src = src;
    }));
    ready.catch(() => {
      if (recentlyUsed.get(key) === ready) recentlyUsed.delete(key);
    });
  }
  recentlyUsed.delete(key);
  recentlyUsed.set(key, ready);
  if (recentlyUsed.size > 12) recentlyUsed.delete(recentlyUsed.keys().next().value);
  return ready;
}

export function loadPaintings(files, onReady, images = {}, priority = 'high') {
  const unique = [...new Set(files)];
  const ready = Promise.all(unique.map(async key => {
    images[key] = await painting(key, priority);
    onReady?.(key + '.webp');
  }));
  return { images, ready, total: unique.length };
}

export function paintCel(ctx, images, cel, size) {
  const w = size * cel.width;
  const h = size * cel.height;
  if (cel.exclude) {
    ctx.save();
    ctx.translate(-w * cel.anchor, -h);
    ctx.scale(w / cel.box[2], h / cel.box[3]);
    ctx.beginPath();
    ctx.rect(0, 0, cel.box[2], cel.box[3]);
    for (const path of cel.exclude) {
      ctx.moveTo(...path[0]);
      for (const [u, v] of path) ctx.lineTo(u, v);
      ctx.closePath();
    }
    ctx.clip('evenodd');
    ctx.drawImage(images[cel.sheet], ...cel.box, 0, 0, cel.box[2], cel.box[3]);
    ctx.restore();
    return;
  }
  ctx.drawImage(images[cel.sheet], ...cel.box, -w * cel.anchor, -h, w, h);
}
