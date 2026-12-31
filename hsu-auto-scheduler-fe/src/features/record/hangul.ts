// 두벌식 자판에서 각 자모를 치는 영문 키. 초성·중성·종성은 유니코드에 놓인 순서다
const INITIAL = "r R s e E f a q Q t T d w W c z x v g".split(" ");
const VOWEL = "k o i O j p u P h hk ho hl y n nj np nl b m ml l".split(" ");
const FINAL = [
  "",
  ..."r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g".split(
    " ",
  ),
];
// 홀로 쓰인 자모 ㄱ(U+3131) ~ ㅣ(U+3163)
const JAMO = [
  ..."r R rt s sw sg e E f fr fa fq ft fx fv fg a q Q qt t T d w W c z x v g".split(
    " ",
  ),
  ...VOWEL,
];

/** 한글 상태로 친 글자를 같은 자리의 영문 키로 되돌린다. 한글이 아닌 글자는 그대로 둔다 */
export const hangulToKeys = (text: string) =>
  text.normalize("NFC").replace(/[ㄱ-ㅣ가-힣]/g, (letter) => {
    const code = letter.charCodeAt(0);
    if (code < 0xac00) return JAMO[code - 0x3131];
    const index = code - 0xac00;
    return (
      INITIAL[Math.floor(index / 588)] +
      VOWEL[Math.floor((index % 588) / 28)] +
      FINAL[index % 28]
    );
  });
