const lists = [
  ['produce', '水果摊', '小学', '主题 01', 'apple 苹果|banana 香蕉|orange 橙子|grapes 葡萄|pear 梨|strawberry 草莓|watermelon 西瓜|pineapple 菠萝|carrot 胡萝卜|tomato 西红柿|eggplant 茄子|broccoli 西兰花|bread 面包|egg 鸡蛋|cheese 奶酪|milk 牛奶'],
  ['animals', '动物伙伴', '小学', '主题 02', 'dog 狗|cat 猫|rabbit 兔子|duck 鸭子|frog 青蛙|panda 熊猫|tiger 老虎|lion 狮子|monkey 猴子|elephant 大象|penguin 企鹅|turtle 乌龟|horse 马|butterfly 蝴蝶|dolphin 海豚|zebra 斑马'],
  ['school', '教室百宝箱', '小学', '主题 03', 'pencil 铅笔|ruler 尺子|eraser 橡皮|schoolbag 书包|scissors 剪刀|glue 胶水|chalk 粉笔|notebook 笔记本|desk 书桌|chair 椅子|clock 时钟|window 窗户|door 门|blackboard 黑板|book 书|map 地图'],
  ['nature', '天气与野外', '小学', '主题 04', 'cloud 云|rain 雨|snow 雪|wind 风|river 河流|mountain 山|lake 湖泊|forest 森林|island 岛屿|beach 海滩|moon 月亮|star 星星|sun 太阳|rainbow 彩虹|leaf 叶子|flower 花'],
  ['people', '身体与家人', '小学', '主题 05', 'ear 耳朵|eye 眼睛|nose 鼻子|mouth 嘴巴|hand 手|foot 脚|arm 手臂|leg 腿|finger 手指|shoulder 肩膀|mother 母亲|father 父亲|brother 兄弟|sister 姐妹|aunt 阿姨|uncle 叔叔'],
  ['colors', '颜色与数字', '小学', '主题 06', 'red 红色|blue 蓝色|green 绿色|yellow 黄色|purple 紫色|pink 粉色|black 黑色|white 白色|one 一|two 二|three 三|four 四|five 五|six 六|seven 七|eight 八'],
  ['habits', '生活与频率', '初中', '主题 07', 'always 总是|usually 通常|often 经常|sometimes 有时|seldom 很少|never 从不|weekly 每周|daily 每天|already 已经|soon 很快|almost 几乎|together 一起|early 提早|late 迟到的|everywhere 到处|perhaps 或许|enough 足够的|especially 尤其'],
  ['actions', '常见动词短语', '初中', '主题 08', 'get up 起床|come in 进来|look after 照顾|take off 脱下|turn down 调低|pick up 捡起|hand in 上交|find out 查明|give up 放弃|go over 复习|grow up 长大|cut down 砍倒|put away 收好|run out 用完|wake up 醒来|set off 出发'],
  ['qualities', '描述与感受', '初中', '主题 09', 'brave 勇敢的|calm 冷静的|curious 好奇的|honest 诚实的|patient 耐心的|proud 自豪的|quiet 安静的|careful 仔细的|helpful 乐于助人的|kind 善良的|friendly 友好的|strict 严格的|creative 有创造力的|confident 自信的|nervous 紧张的|surprised 惊讶的']
];

export const builtins = lists.map(([id, name, grade, unit, pairs]) => ({
  id, name, grade, unit,
  words: pairs.split('|').map(pair => {
    const split = pair.lastIndexOf(' ');
    return { en: pair.slice(0, split), zh: pair.slice(split + 1) };
  })
}));

export const modes = [
  ['picture', '看图选英文'], ['en', '英文选中文'],
  ['zh', '中文选英文'], ['mix', '混合文字题']
];

export const defaults = {
  listId: 'produce', mode: 'picture', length: 'normal', seconds: 10, speech: false,
  roster: ['ember', 'spring'], names: ['', ''], sound: true,
  stage: 'skyline', music: true, motion: 'auto'
};

export function textToWords(text) {
  const words = [];
  let rejected = 0;
  for (const line of text.split(/\r?\n/).map(item => item.trim()).filter(Boolean)) {
    const pair = line.includes('\t')
      ? line.match(/^([^\t]+)\t+(.+)$/u)
      : line.match(/^(.+?)(?:[,，]+\s*|\s+(?=[\u3400-\u9fff]))(.+)$/u);
    if (pair) words.push({ en: pair[1].trim(), zh: pair[2].trim() });
    else rejected++;
  }
  return normalizeWords(words, rejected);
}

export function normalizeWords(input, rejected = 0) {
  const seen = new Set();
  const words = [];
  for (const item of input) {
    const en = typeof item?.en === 'string' ? item.en.trim() : '';
    const zh = typeof item?.zh === 'string' ? item.zh.trim() : '';
    const key = en.toLocaleLowerCase('en');
    if (!en || !zh || en.length > 96 || zh.length > 160 || seen.has(key) || words.length >= 1200) {
      rejected++;
      continue;
    }
    seen.add(key);
    words.push({ en, zh });
  }
  return { words, rejected };
}

export function playable(words) {
  return words.length >= 4 && new Set(words.map(word => word.zh)).size >= 4;
}

export function validateImport(payload) {
  const lists = Array.isArray(payload) ? payload : payload?.lists;
  if (!Array.isArray(lists) || !lists.length || lists.length > 100) throw new Error('请选择有效的词表 JSON 文件');
  return lists.map(list => {
    const name = typeof list?.name === 'string' ? list.name.trim().slice(0, 36) : '';
    const { words, rejected } = normalizeWords(Array.isArray(list?.words) ? list.words : []);
    if (!name || rejected || !playable(words)) throw new Error('词表名称或词条格式有误，或者可用词条不足');
    const grade = ['小学', '初中', '高中', '其他'].includes(list.grade) ? list.grade : '其他';
    const unit = typeof list.unit === 'string' ? list.unit.slice(0, 36) : '';
    return { id: newId(), name, grade, unit, words, custom: true };
  });
}

export function newId() {
  return 'custom-' + (globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2));
}

export function shuffled(input, random = Math.random) {
  const result = [...input];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
