import { describe, expect, it } from "vitest";
import { ACTIVE_WINDOW_MS, IDLE_TIMEOUT_MS, activeRecently, shouldPauseActivity, shouldRecordActivity } from "./activity-rules";

describe("Idle protection", () => {
  it("pauses immediately when hidden", () => {
    expect(shouldPauseActivity(true, 1000, 1000)).toBe(true);
  });
  it("pauses at exactly two minutes without interaction", () => {
    expect(IDLE_TIMEOUT_MS).toBe(120_000);
    expect(shouldPauseActivity(false, 1000, 120999)).toBe(false);
    expect(shouldPauseActivity(false, 1000, 121000)).toBe(true);
  });
  it("foreground interaction resets inactivity", () => {
    expect(shouldPauseActivity(false, 121000, 121001)).toBe(false);
  });
  it("records only visible activity and throttles repeated actions", () => {
    expect(shouldRecordActivity(true, null, 1000)).toBe(false);
    expect(shouldRecordActivity(false, null, 1000)).toBe(true);
    expect(shouldRecordActivity(false, 1000, 29999)).toBe(false);
    expect(shouldRecordActivity(false, 1000, 31000)).toBe(true);
  });
  it("counts only activity within the last five minutes", () => {
    const now = Date.parse("2026-12-03T03:30:00Z");
    expect(ACTIVE_WINDOW_MS).toBe(300_000);
    expect(activeRecently("2026-12-03T03:25:00Z", now)).toBe(true);
    expect(activeRecently("2026-12-03T03:24:59Z", now)).toBe(false);
    expect(activeRecently(null, now)).toBe(false);
    expect(activeRecently("2026-12-03T03:30:01Z", now)).toBe(false);
  });
});