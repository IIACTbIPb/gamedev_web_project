import type { RegionId, ZoneId } from '@game/shared';

export const ZONE_NAMES: Record<ZoneId, string> = {
  village: 'Долина реки',
  banditCamp: 'Лагерь бандитов',
  frostlands: 'Зимний край',
};

/** Названия местностей: всплывают на экране, когда игрок в них входит. */
export const REGION_NAMES: Record<RegionId, string> = {
  village: 'Деревня у пагоды',
  fishery: 'Рыбацкий двор',
  windMeadows: 'Ветреные луга',
  boarFields: 'Кабаньи поля',
  cedarForest: 'Кедровый лес',
  mirrorLake: 'Зеркальное озеро',
  bambooGrove: 'Бамбуковая роща',
  bearTerraces: 'Медвежьи террасы',
  mapleGrove: 'Кленовая роща',
  whisperingOaks: 'Шепчущая дубрава',
  oldTemple: 'Старый храм',
  banditOutpost: 'Застава бандитов',
  frostCamp: 'Лагерь у врат',
  frozenLake: 'Замёрзшее озеро',
  whitePines: 'Белый бор',
  mammothFields: 'Кладбище мамонтов',
};
