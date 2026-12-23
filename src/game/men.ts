/**
 * Войска в настоящих числах. Внутри игры армия считается единицами, а на экране одна единица —
 * 10 000 солдат: армия Франции на старте выходит около 170 тысяч, как у Наполеона в 1800 году.
 */
export const SOLDIERS_PER_UNIT = 10_000;

const num = (x: number, digits = 2) => x.toLocaleString('ru-RU', { maximumFractionDigits: digits });

/** 6 → «60 тыс.», 130 → «1,3 млн». */
export function men(units: number) {
  const thousands = Math.abs(units) * (SOLDIERS_PER_UNIT / 1000);
  const sign = units < 0 ? '−' : '';
  return sign + (thousands >= 1000 ? `${num(thousands / 1000)} млн` : `${num(thousands)} тыс.`);
}

/** Коротко, для кружков на карте: 6 → «60к», 130 → «1,3м». */
export function menShort(units: number) {
  const thousands = units * (SOLDIERS_PER_UNIT / 1000);
  return thousands >= 1000 ? `${num(thousands / 1000, 1)}м` : `${thousands}к`;
}

/** Население в тысячах: 2200 → «2,2 млн», 450 → «450 тыс.». */
export function people(thousands: number) {
  return thousands >= 1000 ? `${num(thousands / 1000, 1)} млн` : `${num(thousands)} тыс.`;
}
