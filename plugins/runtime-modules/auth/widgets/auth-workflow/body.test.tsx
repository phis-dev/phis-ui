// @vitest-environment happy-dom

import { act, createElement, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import type { PhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-types/auth-workflow";
import { PhiAuthWorkflowBody } from "./body";

const proof = vi.hoisted(() => ({
  step: { kind: "proof", methods: ["password"], problem: null } as unknown,
}));
vi.mock("../../proof/request", () => ({
  postPhiAuthWithProof: async () => ({ ok: false, step: proof.step }),
}));
vi.mock("../../proof/step", () => ({ PhiAuthProofStep: () => createElement("p", null, "proof step") }));
const passkey = vi.hoisted(() => ({
  supported: false,
  /** The signal each prompt was opened with; the prompt itself answers only an abort. */
  signals: [] as AbortSignal[],
}));
vi.mock("../../webauthn-support", () => ({ usePhiWebAuthnSupported: () => passkey.supported }));
vi.mock("../../passkey-ceremony", () => {
  const ask = (_options: unknown, _messages: unknown, { signal }: { signal: AbortSignal }) => {
    passkey.signals.push(signal);
    return new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
  };
  return {
    PhiPasskeyCeremonyError: Error,
    preparePhiPasskeyOptions: async () => ({ options: {}, preparedAt: Date.now() }),
    readFreshPhiPasskeyOptions: (prepared: { options: unknown } | null) => prepared?.options ?? null,
    requestPhiPasskeyOptions: async () => ({}),
    getPhiPasskeyCredential: ask,
    createPhiPasskeyCredential: ask,
  };
});
const core = vi.hoisted(() => ({
  calls: [] as Array<[string, unknown]>,
  answer: (_path: string): { ok: boolean; status: number; payload: unknown } => ({ ok: true, status: 200, payload: {} }),
}));
vi.mock("../../../../../helpers/client-json-request", () => ({
  requestPhiJson: async (path: string, options: { body?: unknown }) => {
    core.calls.push([path, options.body]);
    return core.answer(path);
  },
  readPhiJsonPayload: async (response: Response) => await response.json().catch(() => null),
  readPhiJsonError: (payload: { error?: string } | null, fallback: string) => payload?.error ?? fallback,
}));
vi.mock("../../../../../components/controls/phi-skeleton-control", () => ({ PhiSkeletonControl: () => null }));
vi.mock("../../../../../helpers/csrf-token", () => ({ readPhiCsrfToken: async () => "csrf" }));
// `send` reads `Retry-After`, so it goes to `fetch` itself; it answers from the same fake Core.
vi.stubGlobal("fetch", async (path: string, init: { body: string }) => {
  core.calls.push([path, JSON.parse(init.body)]);
  const reply = core.answer(path) as { status: number; payload: unknown; retryAfter?: number };
  return new Response(JSON.stringify(reply.payload), {
    status: reply.status,
    headers: reply.retryAfter ? { "retry-after": String(reply.retryAfter) } : {},
  });
});
vi.mock("../../recovery-code-list", () => ({ PhiAuthRecoveryCodeList: () => null }));
vi.mock("../../../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) =>
    createElement("button", { onClick, disabled }, label),
}));
vi.mock("../../../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => createElement("p", null, title),
}));
vi.mock("../../../../../components/controls/phi-flex-control", () => ({
  PhiFlexControl: ({ children }: { children: ReactNode }) => children,
}));
const field = vi.hoisted(() => ({ type: null as null | ((value: string) => void), enter: null as null | (() => void), disabled: false }));
vi.mock("../../../../../components/controls/phi-text-control", () => ({
  PhiTextControl: ({ onChange, onPressEnter, disabled }: {
    onChange: (value: string) => void; onPressEnter?: () => void; disabled?: boolean;
  }) => {
    field.disabled = disabled === true;
    field.type = onChange;
    field.enter = onPressEnter ?? null;
    return null;
  },
}));
vi.mock("../../../../../components/controls/phi-otp-control", () => ({ PhiOtpControl: () => null }));
vi.mock("../../../../../components/controls/phi-qr-code-control", () => ({ PhiQrCodeControl: () => null }));
vi.mock("../../../../../components/controls/phi-typography-control", () => ({
  PhiTypographyControl: ({ children }: { children: ReactNode }) => children ?? null,
}));

const labels = {
  startOver: "Sign in as someone else",
  errors: { signOutFailed: "Could not sign out." },
  enroll: { title: "Set up an authenticator app", start: "Start setup" },
  challenge: { useRecovery: "Use a recovery code", useAuthenticator: "Use the authenticator" },
  passkey: { errors: {}, use: "Use a passkey" },
  email: {
    title: "Email code", sentTo: "We sent a code to %1.", resend: "Send a new code", resendWait: "Wait %1",
    notSent: "not sent", wrongCode: "wrong code", expired: "expired", tooMany: "too many", setUp: "Get codes by email",
  },
  verify: "Verify and continue",
  strongFactorTitle: "Strong only",
  signInTooLong: "Too long",
  recovery: { title: "t", description: "d", replaced: "r", acknowledge: "Saved" },
} as unknown as PhiAuthWorkflowBodyLabels;

async function mount(mode: "enroll" | "challenge", onStartOver?: () => Promise<void>) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => {
    root.render(createElement(PhiAuthWorkflowBody, {
      mode, methodKeys: ["totp"], next: "/", labels, proofLabels: {} as never, onComplete: () => undefined,
      onWorkflow: () => undefined, ...(onStartOver ? { onStartOver } : {}),
    }));
  });
  const link = () => [...host.querySelectorAll("button")].find((button) => button.textContent === labels.startOver);
  return { host, link, close: () => act(async () => root.unmount()) };
}

describe("the way out of the second step", () => {
  for (const mode of ["challenge", "enroll"] as const) {
    it(`${mode}: is offered to a waiting sign-in and runs its sign-out`, async () => {
      const onStartOver = vi.fn(async () => undefined);
      const view = await mount(mode, onStartOver);
      await act(async () => view.link()!.click());
      expect(onStartOver).toHaveBeenCalledOnce();
      await view.close();
    });
  }

  it("says so when the sign-out fails", async () => {
    const view = await mount("challenge", async () => { throw new Error("offline"); });
    await act(async () => view.link()!.click());
    expect(view.host.textContent).toContain("Could not sign out.");
    await view.close();
  });

  it("is absent where no sign-in is waiting", async () => {
    const view = await mount("enroll");
    expect(view.link()).toBeUndefined();
    await view.close();
  });
});

describe("a passkey prompt under way", () => {
  async function ask(onStartOver = vi.fn(async () => undefined)) {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    passkey.supported = true;
    passkey.signals.length = 0;
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(createElement(StrictMode, null, createElement(PhiAuthWorkflowBody, {
      mode: "challenge", methodKeys: ["passkey", "totp"], next: "/", labels, proofLabels: {} as never,
      onComplete: () => undefined, onWorkflow: () => undefined, onStartOver,
    }))));
    const button = (label: string) => [...host.querySelectorAll("button")].find((entry) => entry.textContent === label)!;
    await act(async () => button("Use a passkey").click());
    expect(passkey.signals).toHaveLength(1);
    expect(passkey.signals[0]!.aborted).toBe(false);
    expect(field.disabled).toBe(true);
    return { host, button, onStartOver, close: async () => { await act(async () => root.unmount()); passkey.supported = false; } };
  }

  it("is left for the recovery code, whose input and button work at once", async () => {
    core.answer = () => ({ ok: true, status: 200, payload: { complete: true, next: "/" } });
    const view = await ask();
    await act(async () => view.button("Use a recovery code").click());
    expect(passkey.signals[0]!.aborted).toBe(true);
    expect(field.disabled).toBe(false);
    expect(view.host.textContent).not.toContain("aborted");
    await act(async () => field.type!("aaaaa-bbbbb"));
    await act(async () => view.button(labels.verify).click());
    expect(core.calls.at(-1)).toEqual(["/api/auth/workflow/verify", { methodKey: "recovery-code", code: "aaaaa-bbbbb" }]);
    await view.close();
  });

  it("is left for another account", async () => {
    const view = await ask();
    expect(view.button(labels.startOver).disabled).toBe(false);
    await act(async () => view.button(labels.startOver).click());
    expect(passkey.signals[0]!.aborted).toBe(true);
    expect(view.onStartOver).toHaveBeenCalledOnce();
    // Signing out is under way: the step stays busy, although the ceremony it left ended meanwhile.
    expect(field.disabled).toBe(true);
    await view.close();
  });

  it("goes with the step", async () => {
    const view = await ask();
    await view.close();
    expect(passkey.signals[0]!.aborted).toBe(true);
  });
});

describe("the proof asked of an enrolment", () => {
  it("keeps what is being set up in view", async () => {
    const view = await mount("enroll");
    const start = [...view.host.querySelectorAll("button")].find((button) => button.textContent === "Start setup")!;
    await act(async () => start.click());
    expect(view.host.textContent).toContain("proof step");
    expect(view.host.textContent).toContain("Set up an authenticator app");
    await view.close();
  });
});

async function mountEmail(onWorkflow = vi.fn(), strict = true) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  core.calls.length = 0;
  const host = document.createElement("div");
  const root = createRoot(host);
  const body = createElement(PhiAuthWorkflowBody, {
    mode: "challenge", methodKeys: ["email-otp"], next: "/", labels, proofLabels: {} as never,
    onComplete: () => undefined, onWorkflow,
  });
  await act(async () => root.render(strict ? createElement(StrictMode, null, body) : body));
  const verify = () => [...host.querySelectorAll("button")].find((button) => button.textContent === labels.verify)!;
  return { host, verify, onWorkflow, close: () => act(async () => root.unmount()) };
}

const sent = { ok: true, status: 200, payload: { sentTo: "a…@example.org", expiresAt: "2026-12-24T12:00:00Z", resendAfter: 60 } };

describe("the emailed code at sign-in", () => {
  it("is asked for once under a double mount and says where it went", async () => {
    core.answer = () => sent;
    const view = await mountEmail();
    expect(core.calls).toEqual([["/api/auth/workflow/email/send", { purpose: "sign-in", resend: false }]]);
    expect(view.host.textContent).toContain("We sent a code to a…@example.org.");
    expect(view.host.textContent).toContain("Wait 60");
    expect(view.verify().disabled).toBe(true);
    await view.close();
  });

  it("sends the code on Enter and hands over the step Core asks next", async () => {
    const workflow = { state: "factor-enrollment-required", methodKeys: ["totp"], recoveryCodes: true, next: "/" };
    core.answer = (path) => path.endsWith("/send") ? sent : { ok: true, status: 200, payload: { complete: false, workflow } };
    const view = await mountEmail();
    await act(async () => field.type!("123456"));
    await act(async () => field.enter!());
    expect(core.calls.at(-1)).toEqual(["/api/auth/workflow/verify", { methodKey: "email-otp", code: "123456" }]);
    expect(view.onWorkflow).toHaveBeenCalledWith(workflow);
    await view.close();
  });

  for (const [name, reply, words] of [
    ["a wrong code", { status: 400, payload: { code: "email_code_refused" } }, "wrong code"],
    ["a dead code", { status: 400, payload: { code: "email_code_expired" } }, "expired"],
    ["a sign-in that ran out", { status: 409, payload: { error: "Factor challenge required." } }, "Too long"],
  ] as const) {
    it(`says ${name} in words`, async () => {
      core.answer = (path) => path.endsWith("/send") ? sent : { ok: false, ...reply };
      const view = await mountEmail();
      await act(async () => field.type!("123456"));
      await act(async () => view.verify().click());
      expect(view.host.textContent).toContain(words);
      await view.close();
    });
  }

  it("counts down a wait without calling it a failure, and names a spent hour", async () => {
    const limited = (retryAfter: number) => ({ ok: false, status: 429, retryAfter, payload: { code: "too_many_attempts" } });
    core.answer = () => limited(40);
    const soon = await mountEmail();
    expect(soon.host.textContent).toContain("Wait 40");
    expect(soon.host.textContent).not.toContain("too many");
    await soon.close();
    core.answer = () => limited(1800);
    const spent = await mountEmail();
    expect(spent.host.textContent).toContain("too many");
    await spent.close();
  });

  // The Site may have the method off (Core asks it once, on the way to setting up another): the step is
  // drawn from the challenge's `methodKeys` alone, and no setting or manifest reaches this body.
  it("is drawn, sent and verified where the challenge lists it, whatever the Site offers", async () => {
    const workflow = { state: "factor-enrollment-required", methodKeys: ["totp", "passkey"], recoveryCodes: true, next: "/" };
    core.answer = (path) => path.endsWith("/send") ? sent : { ok: true, status: 200, payload: { complete: false, workflow } };
    const view = await mountEmail();
    await act(async () => field.type!("123456"));
    await act(async () => view.verify().click());
    expect(core.calls.map(([path]) => path)).toEqual(["/api/auth/workflow/email/send", "/api/auth/workflow/verify"]);
    expect(view.onWorkflow).toHaveBeenCalledWith(workflow);
    await view.close();
  });

  it("shows the wait, not an error, where the first send of the step finds a mail still in flight", async () => {
    core.answer = () => ({ ok: false, status: 429, retryAfter: 25, payload: { code: "too_many_attempts", error: "Too many attempts. Try again later." } });
    const view = await mountEmail();
    expect(core.calls).toHaveLength(1);
    expect(view.host.textContent).toContain("Wait 25");
    expect(view.host.textContent).not.toContain("too many");
    expect(view.host.textContent).not.toContain("Too many");
    await view.close();
  });

  it("shows the codes a step brought before it goes on to the next one", async () => {
    const workflow = { state: "factor-enrollment-required", methodKeys: ["totp"], recoveryCodes: true, next: "/" };
    core.answer = (path) => path.endsWith("/send")
      ? sent
      : { ok: true, status: 200, payload: { complete: false, workflow, recoveryCodes: ["aaaaa-bbbbb"] } };
    const view = await mountEmail();
    await act(async () => field.type!("123456"));
    await act(async () => field.enter!());
    expect(view.onWorkflow).not.toHaveBeenCalled();
    const saved = [...view.host.querySelectorAll("button")].find((button) => button.textContent === "Saved")!;
    await act(async () => saved.click());
    expect(view.onWorkflow).toHaveBeenCalledWith(workflow);
    await view.close();
  });

  it("refuses a next step that is not whole", async () => {
    core.answer = (path) => path.endsWith("/send")
      ? sent
      : { ok: true, status: 200, payload: { complete: false, workflow: { state: "factor-enrollment-required" } } };
    const view = await mountEmail();
    await act(async () => field.type!("123456"));
    await act(async () => field.enter!());
    expect(view.onWorkflow).not.toHaveBeenCalled();
    await view.close();
  });

  it("says that the mail did not go out and lets a new one be asked at once", async () => {
    core.answer = () => ({ ok: false, status: 503, payload: { code: "email_code_not_sent" } });
    const view = await mountEmail();
    expect(view.host.textContent).toContain("not sent");
    const resend = [...view.host.querySelectorAll("button")].find((button) => button.textContent === "Send a new code")!;
    expect(resend.disabled).toBe(false);
    await view.close();
  });
});

describe("turning the email code on while a code is still being sent", () => {
  async function setUp(seconds: number) {
    proof.step = { kind: "failed", status: 429, code: "too_many_attempts", message: null, problem: { kind: "too-many", seconds } };
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(createElement(PhiAuthWorkflowBody, {
      mode: "enroll", methodKeys: ["totp", "email-otp"], next: "/", labels, proofLabels: {} as never,
      onComplete: () => undefined, onWorkflow: () => undefined,
    })));
    await act(async () => [...host.querySelectorAll("button")].find((button) => button.textContent === labels.email.setUp)!.click());
    const text = host.textContent;
    await act(async () => root.unmount());
    return text;
  }

  it("says how long to wait, and leaves a spent budget to the step that names it", async () => {
    const soon = await setUp(25);
    expect(soon).toContain("Wait 25");
    expect(soon).not.toContain("proof step");
    // The proof step states "Too many attempts" from the problem it is handed.
    expect(await setUp(1800)).toContain("proof step");
  });
});
