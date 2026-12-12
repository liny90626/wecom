import type { OpenClawConfig } from "openclaw/plugin-sdk/core";
import { describe, expect, it, vi } from "vitest";

import { buildMetadataUserId, listAffinityProviderIds, wrapSessionAffinityStreamFn } from "./index.js";

const noOwners = () => undefined;

function config(extra: Record<string, unknown> = {}): OpenClawConfig {
  return {
    models: {
      providers: {
        "it-server": { api: "anthropic-messages", baseUrl: "https://relay.example", models: [] },
        mixed: { baseUrl: "https://mixed.example", models: [{ id: "c", api: "anthropic-messages" }] },
        deepseek: { api: "openai-completions", baseUrl: "https://ds.example", models: [] },
        anthropic: { api: "anthropic-messages", baseUrl: "https://proxy.example", models: [] },
      },
    },
    ...extra,
  } as unknown as OpenClawConfig;
}

describe("listAffinityProviderIds", () => {
  it("picks custom Anthropic Messages providers that no plugin owns", () => {
    const owners = (id: string) => (id === "anthropic" ? ["anthropic"] : undefined);
    expect(listAffinityProviderIds(config(), owners)).toEqual(["it-server", "mixed"]);
  });

  it("is off when channels.wecom.upstreamSessionAffinity is false", () => {
    const cfg = config({ channels: { wecom: { upstreamSessionAffinity: false } } });
    expect(listAffinityProviderIds(cfg, noOwners)).toEqual([]);
  });
});

describe("wrapSessionAffinityStreamFn", () => {
  const anthropicModel = { api: "anthropic-messages" } as never;
  const context = {} as never;

  function wrap() {
    const inner = vi.fn();
    const wrapped = wrapSessionAffinityStreamFn({ streamFn: inner } as never)!;
    return { inner, wrapped };
  }

  it("sends the session id as sub2api-style metadata.user_id", () => {
    const { inner, wrapped } = wrap();
    wrapped(anthropicModel, context, { sessionId: "sess-1", maxTokens: 10 });
    const options = inner.mock.calls[0]![2];
    expect(options.maxTokens).toBe(10);
    expect(JSON.parse(options.metadata.user_id)).toEqual({
      device_id: expect.stringMatching(/^[0-9a-f]{64}$/),
      account_uuid: "",
      session_id: "sess-1",
    });
    expect(options.metadata.user_id).toBe(buildMetadataUserId("sess-1"));
  });

  it("keeps an existing user_id, other APIs, and calls without a session", () => {
    const { inner, wrapped } = wrap();
    const own = { sessionId: "s", metadata: { user_id: "mine" } };
    wrapped(anthropicModel, context, own);
    wrapped({ api: "openai-completions" } as never, context, { sessionId: "s" });
    wrapped(anthropicModel, context, {});
    expect(inner.mock.calls[0]![2]).toBe(own);
    expect(inner.mock.calls[1]![2]).toEqual({ sessionId: "s" });
    expect(inner.mock.calls[2]![2]).toEqual({});
  });
});
