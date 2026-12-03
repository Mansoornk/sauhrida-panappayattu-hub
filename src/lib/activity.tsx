import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { focusManager, onlineManager, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRole } from "./role-context";
import { recordMemberActivity } from "./payatt.functions";
import { IDLE_TIMEOUT_MS, shouldRecordActivity } from "./activity-rules";

const ActivityContext = createContext(true);
export function useAppActive() { return useContext(ActivityContext); }

/** Only browser activity, never a heartbeat: paused queries retain their last cached view. */
export function ActivityProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(true);
  const qc = useQueryClient();
  const { member } = useRole();
  const record = useServerFn(recordMemberActivity);
  const lastWrite = useRef<number | null>(null);
  const identity = useRef<string | null>(null);

  useEffect(() => {
    let running = !document.hidden;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;
    if (identity.current !== member?.memberId) {
      identity.current = member?.memberId ?? null;
      lastWrite.current = null;
    }
    const apply = () => {
      setActive(running);
      focusManager.setFocused(running);
      onlineManager.setOnline(running && navigator.onLine);
    };
    const pause = () => {
      running = false;
      if (idleTimer) clearTimeout(idleTimer);
      apply();
    };
    const arm = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(pause, IDLE_TIMEOUT_MS);
    };
    const seen = () => {
      const now = Date.now();
      if (!member || member.mustChange || !shouldRecordActivity(document.hidden, lastWrite.current, now)) return;
      lastWrite.current = now;
      void record({ data: { member_token: member.token } }).catch(() => {
        if (!disposed) lastWrite.current = null;
      });
    };
    const interact = (event: Event) => {
      if (document.hidden) return;
      const resumed = !running;
      running = true;
      apply();
      arm();
      if (resumed) void qc.invalidateQueries();
      // Scroll/touch activity resets idle time; only opens and actions record last seen.
      if (resumed || event.type === "click" || event.type === "submit") seen();
    };
    const visible = () => {
      if (document.hidden) pause();
      // Bringing a tab back does not reconnect until an interaction follows.
      else seen();
    };
    const network = () => apply();
    // Replace Query's default focus/online event listeners: tab focus alone must not resume.
    focusManager.setEventListener(() => () => {});
    onlineManager.setEventListener(() => () => {});
    apply();
    if (running) { arm(); seen(); }
    const events = ["pointerdown", "touchstart", "scroll", "keydown", "click", "submit"];
    for (const name of events) document.addEventListener(name, interact, { capture: true, passive: true });
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      disposed = true;
      if (idleTimer) clearTimeout(idleTimer);
      for (const name of events) document.removeEventListener(name, interact, true);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, [qc, record, member?.token, member?.memberId, member?.mustChange]);

  return <ActivityContext.Provider value={active}>{children}</ActivityContext.Provider>;
}