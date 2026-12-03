"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { hasPushSubscription, pushPublicKey, removePushSubscription, savePushSubscription, sendTestPush } from "@/app/actions/alerts";
import styles from "./alerts.module.css";

type State = "checking" | "unsupported" | "install" | "denied" | "off" | "on" | "noserver";


function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration();
  return existing ?? (await navigator.serviceWorker.register("/sw.js"));
}

/** Turn phone notifications on or off for this device and this person. */
export function Notifications() {
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
        return setState(isIos() && !isInstalled() ? "install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      try {
        const sub = await (await registration()).pushManager.getSubscription();
        setState(sub && (await hasPushSubscription(sub.endpoint)) ? "on" : "off");
      } catch {
        setState("off");
      }
    })();
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        return;
      }
      const key = await pushPublicKey();
      if (!key) {
        setState("noserver");
        return;
      }
      const reg = await registration();
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
      const j = sub.toJSON();
      const r = await savePushSubscription({
        endpoint: sub.endpoint,
        keys: { p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" },
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (!r.ok) throw new Error("save");
      setState("on");
      setMsg("Notifications are on for this device.");
    } catch {
      setMsg("Couldn't turn notifications on. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const sub = await (await registration()).pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      setMsg("Notifications are off for this device.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const sub = await (await registration()).pushManager.getSubscription();
    const r = sub ? await sendTestPush(sub.endpoint) : { ok: false, error: "Turn notifications on first." };
    setBusy(false);
    setMsg(r.ok ? "Sent. It should buzz in a few seconds." : (r.error ?? "Couldn't send."));
  }

  return (
    <section className={styles.notify} aria-label="Notifications on this device">
      <div className={styles.notifyHead}>
        {state === "on" ? <Bell size={20} aria-hidden /> : <BellOff size={20} aria-hidden />}
        <h2 className="t-heading">{state === "on" ? "Notifications are on" : "Notifications on this device"}</h2>
      </div>
      {state === "checking" && <p className={styles.sub}>Checking…</p>}
      {state === "noserver" && <p className={styles.sub}>The ship couldn&apos;t set up notifications. Try again in a minute.</p>}
      {state === "install" && (
        <ol className={styles.steps}>
          <li>
            On iPhone, notifications only work from the installed app. In Safari, tap <strong>Share</strong>, then{" "}
            <strong>Add to Home Screen</strong>.
          </li>
          <li>Open Waypoint from the new home-screen icon, sign in, and come back here.</li>
        </ol>
      )}
      {state === "unsupported" && <p className={styles.sub}>This browser can&apos;t do notifications. Try the installed app or Chrome.</p>}
      {state === "denied" && (
        <p className={styles.sub}>
          Notifications are blocked for Waypoint. Turn them on in this device&apos;s settings (Settings, Notifications, Waypoint), then come
          back.
        </p>
      )}
      {state === "off" && (
        <>
          <p className={styles.sub}>
            Get a buzz for your reminders, thaw and crockpot reminders when you&apos;re cooking, and duties due soon. Quiet from 9 PM to 7 AM.
          </p>
          <button type="button" className="btn btn-primary" onClick={turnOn} disabled={busy}>
            Turn on notifications
          </button>
        </>
      )}
      {state === "on" && (
        <div className={styles.actions}>
          <button type="button" className="btn" onClick={test} disabled={busy}>
            Send a test
          </button>
          <button type="button" className="btn btn-ghost" onClick={turnOff} disabled={busy}>
            Turn off
          </button>
        </div>
      )}
      <p className={styles.status} role="status" aria-live="polite">
        {msg ?? ""}
      </p>
    </section>
  );
}
