import { expect, test } from "vitest";
import { hangulToKeys } from "./hangul";

test("첫 글자만 한글로 들어온 비밀번호를 되돌린다", () => {
  expect(hangulToKeys("ㅁbc123!")).toBe("abc123!");
  expect(hangulToKeys("ㅃwerty")).toBe("Qwerty");
});

test("글자로 합쳐진 한글도 친 순서대로 되돌린다", () => {
  expect(hangulToKeys("한성대")).toBe("gkstjdeo");
  expect(hangulToKeys("꽉뷁")).toBe("Rhkrqnpfr");
  expect(hangulToKeys("ㄳㅢ")).toBe("rtml");
  expect(hangulToKeys("가힣")).toBe("rkglg");
});

test("홀로 쓰인 자모는 모두 제 키로 바뀐다", () => {
  expect(
    hangulToKeys("ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡ"),
  ).toBe("qwertyuiopasdfghjklzxcvbnm");
  expect(hangulToKeys("ㅃㅉㄸㄲㅆㅒㅖ")).toBe("QWERTOP");
});

test("한글이 없으면 그대로 둔다", () => {
  expect(hangulToKeys("Abc 123!@#")).toBe("Abc 123!@#");
});
