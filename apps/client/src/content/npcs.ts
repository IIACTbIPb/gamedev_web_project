import type { NpcId, QuestId } from '@game/shared';

export interface NpcView {
  name: string;
  role: string;
  greeting: string;
  url: string;
}

const figure = (name: string): string => `/world/figures/${name}.glb`;

export const NPC_VIEWS: Record<NpcId, NpcView> = {
  elder: {
    name: 'Старейшина Вэнь',
    role: 'Задания',
    greeting:
      'Здесь, внутри речной петли, никто не поднимет на тебя руку. А вот за мостами каждый сам за себя.',
    url: figure('elder'),
  },
  apothecary: {
    name: 'Мэй',
    role: 'Аптекарь',
    greeting: 'Зелья свежие, утреннего сбора. За реку без них не ходи.',
    url: figure('apothecary'),
  },
  grocer: {
    name: 'Толстяк Бао',
    role: 'Лавочник',
    greeting: 'Пирожки, зелья, честные цены! И рыбу твою возьму, и клыки.',
    url: figure('grocer'),
  },
  furTrader: {
    name: 'Ган',
    role: 'Трофеи и доспехи',
    greeting: 'Шкуры, когти, жетоны — неси всё. А окрепнешь — подберу доспех по плечу.',
    url: figure('furTrader'),
  },
  blacksmith: {
    name: 'Кузнец Тао',
    role: 'Оружие и заточка',
    greeting:
      'Ни клинок, ни доспех я не испорчу, слово мастера. А вот железо и трофеи уйдут, даже если не выйдет.',
    url: figure('blacksmith'),
  },
  gateGuard: {
    name: 'Стражник Лю',
    role: 'Задания',
    greeting: 'Мост охраняю я, а дорогу за ним — никто. Держись подальше от стай.',
    url: figure('gateGuard'),
  },
  hunter: {
    name: 'Охотница Цзин',
    role: 'Задания',
    greeting: 'Тронешь одного — ответят все. Выбирай место для боя раньше, чем цель.',
    url: figure('hunter'),
  },
  fisherman: {
    name: 'Рыбак Хо',
    role: 'Рыбалка',
    greeting:
      'Встань на причал и закинь удочку. Поплавок нырнёт — подсекай сразу, рыба ждать не станет.',
    url: figure('fisherman'),
  },
};

export interface QuestView {
  title: string;
  offer: string;
  /** Короткая строка для списка заданий на экране. */
  goal: string;
}

export const QUEST_VIEWS: Record<QuestId, QuestView> = {
  strayDogs: {
    title: 'Одичавшие псы',
    offer:
      'Псы сбились в стаи и пугают путников на лугах за восточным мостом. Прогони хотя бы шестерых.',
    goal: 'Одичавшие псы на Ветреных лугах',
  },
  boarTusks: {
    title: 'Клыки для резчика',
    offer: 'Резчику нужны кабаньи клыки. Кабаны роются в полях к югу от реки, у развилки.',
    goal: 'Клыки кабанов с Кабаньих полей',
  },
  firstCatch: {
    title: 'Первый улов',
    offer: 'Принеси мне трёх карпов, и я поверю, что руки у тебя растут откуда надо.',
    goal: 'Карпы: причал у Рыбацкого двора',
  },
  wolfPack: {
    title: 'Стая в кедрах',
    offer: 'Волки держат Кедровый лес на юго-западе. Проредишь стаю — купцы снова поедут к озеру.',
    goal: 'Волки в Кедровом лесу',
  },
  banditBadges: {
    title: 'Жетоны заставы',
    offer: 'На востоке бандиты поставили частокол. За шесть их жетонов заплачу серебром.',
    goal: 'Жетоны с Заставы бандитов',
  },
  bearClaws: {
    title: 'Хозяева террас',
    offer: 'Медведи спустились на террасы, и тропа закрыта. Мне нужны четыре когтя.',
    goal: 'Когти медведей с Медвежьих террас',
  },
  tigerHunt: {
    title: 'Полосатые тени',
    offer: 'В Кленовой роще у старого храма живут тигры. Восемь. Вернёшься — поверю в легенды.',
    goal: 'Тигры в Кленовой роще',
  },
};
