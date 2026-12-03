import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getMyOverdue } from "@/lib/payatt.functions";
import { useAppActive } from "@/lib/activity";
import { useRole } from "@/lib/role-context";
import { todayIST } from "@/lib/payatt-rules";

const SEEN_KEY = "payatt-overdue-alert-day";

/** ~3 s gentle chime (Web Audio). Returns a stop function. */
function playOverdueChime(): () => void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    void ctx.resume();
    [659, 784, 988, 784, 659, 784, 988, 1319].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.36;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
    const close = setTimeout(() => void ctx.close(), 3400);
    return () => {
      clearTimeout(close);
      void ctx.close();
    };
  } catch {
    return () => {};
  }
}

/** Once per morning: banner + vibration + chime for members still unpaid after Payattu day. */
export function OverdueReminder() {
  const active = useAppActive();
  const { member } = useRole();
  const token = member && !member.mustChange ? member.token : null;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const q = useQuery({
    queryKey: ["my-overdue", token],
    queryFn: () => getMyOverdue({ data: { token: token! } }),
    enabled: active && !!token,
    staleTime: 10 * 60_000,
  });
  const [show, setShow] = useState(false);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!q.data?.overdue || !active) return;
    const today = todayIST();
    if (localStorage.getItem(SEEN_KEY) === today) return;
    localStorage.setItem(SEEN_KEY, today);
    setShow(true);
    stopRef.current = playOverdueChime();
    navigator.vibrate?.([500, 200, 500, 200, 500, 200, 500]);
  }, [q.data?.overdue, active]);

  const dismiss = () => {
    stopRef.current();
    navigator.vibrate?.(0);
    setShow(false);
  };

  if (!show) return null;
  return (
    <div className="fixed inset-x-3 top-3 z-50 mx-auto max-w-md" role="alert">
      <div className="relative animate-in slide-in-from-top-4 rounded-2xl border-2 border-destructive bg-card p-4 shadow-gold">
        <button type="button" aria-label="Dismiss reminder" onClick={dismiss} className="absolute right-2 top-2 rounded-full p-1 text-muted-foreground hover:bg-muted">
          <X className="size-4" />
        </button>
        <div className="flex gap-3 pr-6">
          <AlertTriangle className="size-6 shrink-0 animate-pulse text-destructive" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-primary">Payattu day has passed — please complete your pending Payattu payment today</p>
            {q.data?.monthLabel && <p className="mt-0.5 text-xs text-muted-foreground">{q.data.monthLabel}</p>}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={dismiss}>Dismiss</Button>
          {pathname === "/contribute" ? (
            <Button variant="gold" size="sm" onClick={dismiss}>Pay Now</Button>
          ) : (
            <Button asChild variant="gold" size="sm">
              <Link to="/contribute" onClick={dismiss}>Pay Now</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
