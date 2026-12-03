import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ active: true, connect: vi.fn(), disconnect: vi.fn(), remove: vi.fn(), subscribe: vi.fn(), invalidate: vi.fn(), on: vi.fn(), channel: vi.fn() }));
vi.mock("./activity", () => ({ useAppActive: () => mocks.active }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: mocks.invalidate }) }));
vi.mock("./queries", () => ({ SNAPSHOT_KEY: ["snapshot"] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  realtime: { connect: mocks.connect, disconnect: mocks.disconnect },
  channel: mocks.channel,
  removeChannel: mocks.remove,
} }));
import { useLiveDrawSync } from "./live-draw";

afterEach(() => vi.clearAllMocks());
it("removes the subscription and disconnects its socket while paused, then reconnects on interaction", () => {
  const channel = { on: mocks.on, subscribe: mocks.subscribe };
  mocks.active = true;
  mocks.channel.mockReturnValue(channel);
  mocks.on.mockReturnValue(channel);
  mocks.subscribe.mockReturnValue(channel);
  const hook = renderHook(() => useLiveDrawSync());
  expect(mocks.connect).toHaveBeenCalledTimes(1);
  expect(mocks.subscribe).toHaveBeenCalledTimes(1);
  act(() => { mocks.active = false; hook.rerender(); });
  expect(mocks.remove).toHaveBeenCalledWith(channel);
  expect(mocks.disconnect).toHaveBeenCalled();
  expect(mocks.subscribe).toHaveBeenCalledTimes(1);
  act(() => { mocks.active = true; hook.rerender(); });
  expect(mocks.connect).toHaveBeenCalledTimes(2);
  expect(mocks.subscribe).toHaveBeenCalledTimes(2);
  hook.unmount();
});