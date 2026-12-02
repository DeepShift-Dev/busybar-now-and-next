// The few calls Now & Next makes to the BUSY Bar's own HTTP API, with plain fetch.
//
// Why not busy-lib's client (the template's `new BusyBar()`)? Memory: it loads every one of the bar's API calls, a
// large part of the 128 KiB heap held for the whole day the board stays open. These are the same documented requests
// it would send. __BUSY_ADDR__ is the bar's address that busy-cli builds in: localhost, the bar the app runs on.
import type { DisplayDrawParams } from "@busy-app/busy-lib";

export type Element = NonNullable<DisplayDrawParams["elements"]>[number];

const API = `http://${__BUSY_ADDR__}/api`;

/** A request the bar answered with something other than 2xx. 409 means a timer holds the displays (firmware 1.5.1). */
export type Refusal = Error & { readonly status: number };

function refusal(message: string, status: number): Refusal {
  return Object.assign(new Error(message), { status });
}

async function request(method: "GET" | "POST" | "DELETE", path: string, body?: object): Promise<string> {
  const init: RequestInit = body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(`${API}${path}`, init);
  const text = await res.text();
  if (!res.ok) throw refusal(`${method} ${path} answered ${res.status}: ${text.slice(0, 100)}`, res.status);
  return text;
}

/** The two calls of the displays, for src/screen.ts (a stand-in bar takes their place in the tests). */
export interface Displays {
  draw(elements: readonly Element[]): Promise<void>;
  /** Takes away the elements named, or every element of the app. */
  clear(ids?: readonly string[]): Promise<void>;
}

export function displaysOf(app: string): Displays {
  return {
    async draw(elements) {
      await request("POST", "/display/draw", { application_name: app, priority: 50, elements });
    },
    async clear(ids) {
      await request("DELETE", "/display/draw", ids === undefined ? { application_name: app } : { application_name: app, element_ids: ids });
    },
  };
}

/** Plays a sound packed with the app, such as "sounds/change.snd". */
export async function playSound(app: string, path: string): Promise<void> {
  await request("POST", "/audio/play", { application_name: app, path });
}

/** Stops the sound that plays. The bar refuses this when nothing plays. */
export async function stopSound(): Promise<void> {
  await request("DELETE", "/audio/play");
}

/** The app's settings: every field's saved value, or its default. */
export async function readSettings(app: string): Promise<Record<string, unknown>> {
  const answer = JSON.parse(await request("GET", `/apps/settings?app_id=${encodeURIComponent(app)}`)) as { values?: unknown } | null;
  const values = answer?.values;
  if (values === null || typeof values !== "object") throw new Error("the bar sent no settings");
  return values as Record<string, unknown>;
}

/** The bar's clock as it writes it, with its zone: "2026-11-28T16:05:10-08:00". */
export async function readTime(): Promise<string> {
  const answer = JSON.parse(await request("GET", "/time")) as { timestamp?: unknown } | null;
  if (typeof answer?.timestamp !== "string") throw new Error("the bar sent no time");
  return answer.timestamp;
}

/**
 * The bar's own address on the home network, "192.168.1.20", where its web page is: the day is typed there. Null when
 * the bar is not on Wi-Fi or will not say.
 */
export async function readAddress(): Promise<string | null> {
  try {
    const answer = JSON.parse(await request("GET", "/wifi/status")) as { ip_config?: { address?: unknown } } | null;
    const address = answer?.ip_config?.address;
    return typeof address === "string" && address !== "" ? address : null;
  } catch {
    return null;
  }
}
