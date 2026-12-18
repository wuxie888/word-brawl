// Timings are milliseconds on the match clock. Sprite selection, hit detection,
// camera cues and footsteps all sample the same timeline (including on resume).
export const impactDelay = { attack: 288, super: 680 };
export const hitHold = { attack: 45, super: 102 };
export const motionLengths = { attack: 580, super: 1150, hurt: 430 };
export const strikeSteps = {
  attack: { lift: 42, drive: 86, plant: 202, takeoff: 248 },
  super: { lift: 376, drive: 436, plant: 542, takeoff: 608 }
};

export const coreFrames = [
  'guard-low', 'guard-high', 'step-load', 'step-drive', 'run', 'step-brake',
  'windup', 'contact', 'rise', 'low', 'block', 'stagger'
];
export const specialFrames = [
  'special-charge', 'coil', 'special-launch', 'special-impact', 'special-follow', 'dive',
  'landing', 'step-reset', 'knockback', 'down', 'knee', 'win'
];
export const stanceFrames = [
  'brace', 'breathe', 'sink', 'tight-guard', 'lead-knee', 'heel-strike',
  'trail-foot', 'set-feet', 'hop', 'slip', 'jab', 'proud'
];
export const squadFrames = ['guard-low', 'step-load', 'step-drive', 'windup', 'contact', 'special-impact', 'stagger', 'down'];

export function attackVariant(combo) {
  return Math.max(0, (combo - 1) % 3);
}

export function fighterFrame(pose, elapsed, detailed = true, reduced = false, heroId, variant = 0, style = 'strike') {
  const t = elapsed;
  if (pose === 'enter') {
    if (reduced) return 'guard-low';
    return t < 95 ? 'step-load' : t < 171 ? 'step-drive' : t < 243 ? 'run'
      : t < 316 ? 'lead-knee' : t < 378 ? 'heel-strike' : t < 454 ? 'trail-foot'
      : t < 510 ? 'set-feet' : 'brace';
  }
  if (pose === 'shuffle') {
    if (reduced) return 'guard-low';
    return t < 53 ? 'sink' : t < 119 ? 'lead-knee' : t < 198 ? 'heel-strike'
      : t < 262 ? 'trail-foot' : t < 324 ? 'set-feet' : 'brace';
  }
  if (pose === 'idle') {
    if (reduced || !detailed) return 'guard-low';
    const beat = (t + (heroId === 'spring' ? 164 : 0)) % 2500;
    if (beat < 335) return 'guard-low';
    if (beat < 495) return 'brace';
    if (beat < 695) return 'sink';
    if (beat < 882) return 'brace';
    if (beat < 1162) return 'guard-low';
    if (beat < 1374) return 'tight-guard';
    if (beat < 1538) return 'brace';
    if (beat < 1880) return 'guard-low';
    if (beat < 2120) return 'breathe';
    if (beat < 2270) return 'set-feet';
    if (beat < 2400) return 'guard-high';
    return 'set-feet';
  }
  if (pose === 'hurt') return t < 104 ? 'stagger' : t < 239 ? 'knockback'
    : t < 312 ? 'knee' : t < 370 ? 'landing' : 'sink';
  if (pose === 'block') return t < 148 ? 'block' : t < 269 ? 'slip' : 'tight-guard';
  if (pose === 'down') return t < 100 ? 'stagger' : t < 342 && !reduced ? 'knockback' : 'down';
  if (pose === 'win') return t < 174 ? 'recover' : t < 276 ? 'hop' : t < 378 ? 'landing' : t < 565 ? 'proud' : 'win';

  const contact = impactDelay[pose];
  const { lift, drive, plant, takeoff } = strikeSteps[pose];
  const superMove = pose === 'super';
  const flying = heroId === 'spring' || style === 'kick';
  if (t < contact) {
    if (reduced) return t < contact - 100 ? 'guard-low' : 'windup';
    if (t < lift) return superMove ? t < 265 ? 'special-charge' : 'coil' : 'block';
    if (t < drive) return 'step-load';
    if (superMove && !flying && t < drive + 70) return 'special-launch';
    if (t < plant) return t < drive + 60 ? 'step-drive' : 'run';
    if (superMove && flying && t >= takeoff) return 'special-launch';
    if (t >= contact - (superMove ? 56 : 46)) return superMove ? 'coil' : 'windup';
    return 'step-brake';
  }
  const after = t - contact;
  if (reduced) return after < 184 ? superMove ? 'special-impact' : 'contact' : 'guard-low';
  if (superMove) {
    if (after < 140) return 'special-impact';
    if (after < 208) return 'special-follow';
    if (after < 254) return 'dive';
    if (after < 340) return 'step-reset';
    if (after < 407) return 'landing';
    return 'recover';
  }
  if (after < 96) return ['contact', 'low', 'rise'][variant];
  if (after < 138) return variant === 2 ? 'special-follow' : variant === 1 ? 'jab' : 'recover';
  if (after < 214) return variant === 2 ? 'hop' : 'step-reset';
  if (after < 254) return 'landing';
  return 'recover';
}
