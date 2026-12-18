import { delivered } from './delivery.mjs';

export const heroes = [
  { id: 'ember', name: '铆钉', species: '熔炉拳手', team: '港口队', move: '熔核爆裂拳', line: '听见引擎的声音了吗？', style: 'strike', featured: true },
  { id: 'spring', name: '跳线', species: '闪电踢手', team: '跑道队', move: '雷闪回旋踢', line: '眨眼的工夫，就到你身后了。', style: 'kick', featured: true },
  { id: 'drift', name: '漂梭', species: '水獭摔手', team: '港口队', move: '急流转体', line: '顺着你的劲，再把它还给你。', style: 'sweep' },
  { id: 'flare', name: '飞哨', species: '赤鹰拳手', team: '天台队', move: '低空突袭', line: '听见哨声，就该出手了。', style: 'kick' },
  { id: 'rush', name: '赤跑', species: '狐狸短跑手', team: '跑道队', move: '零秒起跑', line: '起跑线上，我只看前面。', style: 'strike' },
  { id: 'anchor', name: '船锚', species: '水牛摔手', team: '机修队', move: '落锚重击', line: '先试试看，能不能推得动我。', style: 'slam' },
  { id: 'tempo', name: '节拍', species: '树蛙舞斗家', team: '海湾队', move: '倒立轮踢', line: '听好了，这一脚踩在正拍。', style: 'kick' },
  { id: 'snow', name: '雪辙', species: '雪豹格斗手', team: '海湾队', move: '逆风连踢', line: '风越急，步子越稳。', style: 'kick' },
  { id: 'loop', name: '斑扣', species: '小熊猫柔道手', team: '机修队', move: '绕臂投摔', line: '扣住了，就轮到我了。', style: 'sweep' },
  { id: 'wing', name: '长翼', species: '白鹤武术家', team: '天台队', move: '展翼双击', line: '多留半步，才有出招的余地。', style: 'strike' }
];

const squads = [
  ['repair', '机修队', [
    ['beaver','齿钳','河狸钳手','双钳合击','两边都咬住了。','sweep'],
    ['armadillo','滚壳','犰狳护卫','贴地翻滚','重心压低，再低一点。','slam'],
    ['ram','角尺','盘羊拳手','折角突进','我这步是量过的。','strike'],
    ['crab','短钳','螃蟹拳手','横步夹击','我走横路，也能最先到。','sweep'],
    ['boar','板牙','野猪修理工','反向撞击','把护肩再系紧半格。','slam'],
    ['pangolin','叠片','穿山甲格斗手','甲片连环','一片接一片，没空隙。','sweep'],
    ['hippo','大垫','河马柔道手','厚垫震落','我落地时让条路。','slam'],
    ['gecko','吸盘','壁虎机灵手','弹壁回旋','哪边都能落脚。','kick']
  ]],
  ['bay', '海湾队', [
    ['seal','滑舷','海豹拳手','低浪滑拳','先滑半步，再给一下。','sweep'],
    ['orca','弦鲸','虎鲸拳手','整浪拍岸','等浪头起来。','slam'],
    ['pelican','兜网','鹈鹕球手','跃空截击','球落下来前出手。','kick'],
    ['octopus','缆结','章鱼摔手','软缆连缠','理顺绳子就好办了。','sweep'],
    ['hammerhead','双桨','锤头鲨运动员','双桨推浪','两边都看得见。','strike'],
    ['puffin','盐豆','海鹦拳手','海风三连','顺风的时候跑两步。','strike'],
    ['turtle','缓湾','海龟武术家','回潮靠击','等它自己退回去。','slam'],
    ['sealion','舵环','海狮划艇手','折舵冲肩','转弯我来喊拍子。','sweep']
  ]],
  ['dock', '港口队', [
    ['muskox','铁栏','麝牛摔手','钢缆撑撞','我把这一头撑住。','slam'],
    ['wolf','夜巡','灰狼踢手','码头夜袭','跑过三盏灯就到了。','kick'],
    ['gorilla','鼓槌','大猩猩拳手','连鼓重拳','先敲一声试试。','slam'],
    ['bear','配重','棕熊力量选手','稳步破势','把重量踩到脚跟。','slam'],
    ['hyena','递件','鬣狗速递员','闪送快拳','签收一下，马上到。','strike'],
    ['walrus','白缆','海象拳手','回缆撞击','绳一绷紧，我就走。','sweep'],
    ['rhino','耐磨','犀牛格斗手','破浪肩撞','这块补丁还能再撑一场。','slam'],
    ['jaguar','斑轨','美洲豹格斗手','交轨三步','脚步快，声音轻。','kick']
  ]],
  ['roof', '天台队', [
    ['falcon','俯点','游隼拳手','低空折线','把那段留给我冲刺。','strike'],
    ['owl','月沿','仓鸮格斗手','夜航前扫','灯暗下来，我看得更清。','sweep'],
    ['crow','黑檐','乌鸦街斗手','影翼快拳','楼梯有条近路。','strike'],
    ['parrot','火羽','鹦鹉泰拳手','斜羽飞膝','先让观众听见一声。','kick'],
    ['egret','白塔','白鹭拳手','塔影回击','伸得刚刚好就行。','strike'],
    ['kingfisher','蓝哨','翠鸟拳手','破水直刺','点对了就往下落。','kick'],
    ['magpie','喜讯','喜鹊格斗手','交错连击','今晚会传出好消息。','sweep'],
    ['kestrel','棕翼','红隼格斗手','悬风侧踢','我能在风里停一拍。','kick']
  ]],
  ['track', '跑道队', [
    ['cheetah','短距','猎豹短跑手','终点加速','只剩最后十米了。','strike'],
    ['hare','长弧','野兔跑手','外道高踢','弯道要记得压肩。','kick'],
    ['capybara','慢拍','水豚格斗手','压线反推','跑快一步也还是我。','sweep'],
    ['roo','跳杆','袋鼠踢手','跨栏连踢','第二杆我就跟上你。','kick'],
    ['meerkat','高瞭','狐獴格斗手','高看三步','我能看见你先动哪只脚。','strike'],
    ['skunk','尾迹','臭鼬跑手','拖尾回身','我刚才走的是外线。','sweep'],
    ['cat','三分','黑猫球手','跃起盖帽','我在高点等你。','kick'],
    ['ferret','折步','雪貂跑手','交叉突进','往回一步，照样能超车。','strike']
  ]]
];

for (const [group, team, entries] of squads) {
  for (const [key, name, species, move, line, style] of entries) {
    heroes.push({ id: group + '-' + key, name, species, team, move, line, style });
  }
}

export const illustrated = new Set(['produce', 'animals', 'school', 'nature']);

export const stages = [
  { id: 'skyline', name: '落日天台' },
  { id: 'shrine', name: '月下云巅' },
  { id: 'tunnel', name: '霓虹快线' }
];

// The offline build stores each binary once. Materialise only the pictures
// actually viewed, without inserting megabytes of base64 into the DOM.
export function art(file) {
  if (delivered(file)) return delivered(file);
  const packed = globalThis.__WORD_BRAWL_ART__;
  if (!packed || !packed[file]) {
    const path = globalThis.__WORD_BRAWL_FILES__?.[file] ?? 'assets/' + file;
    return new URL(path, document.baseURI).href;
  }
  if (!packed[file].startsWith('blob:')) {
    const data = atob(packed[file]);
    const pixels = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) pixels[i] = data.charCodeAt(i);
    packed[file] = URL.createObjectURL(new Blob([pixels], { type: 'image/webp' }));
  }
  return packed[file];
}

export function portrait(hero) {
  return art('p-' + hero.id + '.webp');
}

// Each fighting portrait has one register for the HUD and the larger cut-in.
// The first painting contains both leads. Each subsequent sheet contains four
// horizontal strips. Insets keep the neighbouring strip out of scaled crops.
export function closeup(hero) {
  const index = heroes.findIndex(h => h.id === hero.id);
  const lead = index < 2;
  const group = index - (index - 2) % 4;
  const row = lead ? index : index - group;
  const rows = lead ? 2 : 4;
  const inset = lead ? .005 : .032;
  const sheet = lead ? 'versus' : 'faces-' + group;
  const center = lead ? (index ? .44 : .56) : group === 2 ? .569 : .57;
  return { sheet, center, mirrored: index === 1, top: (row + inset)/rows, height: (1 - 2*inset)/rows };
}

export function wordFile(list, word) {
  return list + '-' + word.toLowerCase().replaceAll(' ', '-') + '.webp';
}

export function wordArt(list, word) {
  return art(wordFile(list, word));
}
