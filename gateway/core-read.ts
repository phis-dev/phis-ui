import { cache } from "react";

import { createPhiCoreReadSignal } from "../helpers/core-read-signal";

type PhiCoreReadAnswer = {
  status: number;
  statusText: string;
  headers: Headers;
  body: string;
};

/* One store per server render; a Route Handler or Server Action gets a new one and so asks Core itself. */
const readRequestStore = cache(() => new Map<string, Promise<PhiCoreReadAnswer>>());

async function loadPhiCoreRead(url: string, headers: HeadersInit): Promise<PhiCoreReadAnswer> {
  const response = await fetch(url, {
    method: "GET",
    headers,
    cache: "no-store",
    signal: createPhiCoreReadSignal(),
  });
  return {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    body: await response.text(),
  };
}

/**
 * A GET to Core, bounded in time and asked once per render for the same address and headers: React leaves a
 * `fetch` with a signal out of its own deduplication. Every caller gets its own `Response` to parse.
 */
export async function fetchPhiCoreRead(url: string, headers: HeadersInit): Promise<Response> {
  const store = readRequestStore();
  const key = JSON.stringify([url, [...new Headers(headers)]]);
  let answer = store.get(key);
  if (!answer) {
    answer = loadPhiCoreRead(url, headers);
    store.set(key, answer);
  }
  const { status, statusText, headers: responseHeaders, body } = await answer;
  const bodiless = status === 204 || status === 205 || status === 304;
  return new Response(bodiless ? null : body, { status, statusText, headers: responseHeaders });
}
