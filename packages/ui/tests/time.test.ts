// How long something took is worded one way in every group.
import assert from "node:assert/strict";
import { test } from "vitest";
import { conversationWords } from "../src/conversation/index.ts";
import { formatDuration } from "../src/data/core/format.ts";
import { agoTime } from "../src/foundation/format.ts";
import { relativeTime, spokenDuration } from "../src/foundation/Time.tsx";
import { operationsWords } from "../src/operations/index.ts";

const lengths = [24_000, 200_000, 300_000, 7_500_000, 273_600_000];

test("a length of time takes its two largest units", () => {
  assert.deepEqual(lengths.map(ms => spokenDuration(ms)), ["24 秒", "3 分 20 秒", "5 分钟", "2 小时 5 分", "3 天 4 小时"]);
  assert.deepEqual(lengths.map(ms => spokenDuration(ms, "en")), ["24s", "3m 20s", "5m", "2h 5m", "3d 4h"]);
});

test("how long ago something was is spaced as a length of time is", () => {
  const now = new Date(2026, 11, 28, 15).getTime(), zh = { locale: "zh-Hans-CN", justNow: "刚刚" }, ago = [180_000, 7_500_000];
  assert.deepEqual(ago.map(ms => relativeTime(now - ms, now, zh)), ["3 分钟前", "2 小时前"]);
  assert.deepEqual([...ago, 259_200_000].map(ms => agoTime(now - ms, now, zh.locale, zh.justNow)), ["3 分钟前", "2 小时前", "3 天前"]);
});

test("what is known by its day alone is told as that day", () => {
  const now = new Date(2026, 11, 28, 15).getTime(), zh = { locale: "zh-Hans-CN", justNow: "刚刚" }, days = ["2026-12-28", "2026-12-27", "2026-12-25", "2026-12-01"];
  assert.deepEqual(days.map(day => relativeTime(day, now, zh)), ["今天", "昨天", "星期五", "12月1日"]);
  assert.deepEqual(days.map(day => agoTime(day, now, zh.locale, zh.justNow)), ["今天", "昨天", "3 天前", "12月1日"]);
});

test("every group words it so", () => {
  for (const ms of lengths) assert.deepEqual([conversationWords.zh.duration(ms), operationsWords.zh.span(ms), formatDuration(ms)], Array(3).fill(spokenDuration(ms)));
});
