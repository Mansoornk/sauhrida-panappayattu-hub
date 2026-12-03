import { describe, expect, it } from "vitest";
import { isPushServiceEndpoint } from "./push-endpoint";

describe("isPushServiceEndpoint", () => {
  it("accepts browser push services", () => {
    expect(isPushServiceEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushServiceEndpoint("https://web.push.apple.com/QK")).toBe(true);
  });
  it("rejects other addresses", () => {
    expect(isPushServiceEndpoint("https://evil.example.com/hook")).toBe(false);
    expect(isPushServiceEndpoint("https://fcm.googleapis.com.evil.com/x")).toBe(false);
    expect(isPushServiceEndpoint("http://fcm.googleapis.com/x")).toBe(false);
  });
});
