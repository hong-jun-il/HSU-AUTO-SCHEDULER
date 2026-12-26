/** 끝소리에 받침이 있는지. 숫자는 읽는 소리로 본다 (3 → 삼). */
function hasFinal(word: string): boolean {
  const last = word.at(-1) ?? "";
  const spoken = /\d/.test(last) ? "영일이삼사오육칠팔구"[Number(last)] : last;
  const code = spoken.charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 > 0;
}

/** 받침에 따라 "과" 또는 "와"를 붙인다 (알고리즘과, 자료구조와). */
export const withGwa = (word: string) => word + (hasFinal(word) ? "과" : "와");

/** 받침에 따라 "을" 또는 "를"을 붙인다. */
export const withEul = (word: string) => word + (hasFinal(word) ? "을" : "를");
