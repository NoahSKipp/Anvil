import { expect, it } from "vitest";
import { clipSize } from "./video-clip";

it("shrinks clips to 720p with even sides", () => {
  expect(clipSize(1080, 1920)).toEqual({ width: 720, height: 1280 });
  expect(clipSize(3840, 2160)).toEqual({ width: 1280, height: 720 });
  expect(clipSize(1080, 2400)).toEqual({ width: 576, height: 1280 });
  expect(clipSize(321, 241)).toEqual({ width: 322, height: 242 });
});
