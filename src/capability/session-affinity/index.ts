import { createHash } from "node:crypto";

import type { OpenClawConfig, OpenClawPluginApi } from "openclaw/plugin-sdk/core";
import { resolveOwningPluginIdsForProvider } from "openclaw/plugin-sdk/provider-catalog-runtime";

import type { WecomConfig } from "../../types/config.js";

/**
 * Upstream session affinity for Anthropic Messages relays (New API → sub2api).
 *
 * OpenClaw never sends `metadata.user_id`, so sub2api falls back to hashing the
 * cache-marked latest user message, which changes every turn: one person's
 * consecutive turns may land on different upstream accounts and miss the
 * prompt cache. This wraps the operator-defined Anthropic Messages providers
 * and passes the session id the way Claude Code does, so sub2api keeps every
 * OpenClaw session (one person in one agent) on one account.
 *
 * `device_id` only has to be non-empty and stable; it carries no host data.
 */
const ANTHROPIC_MESSAGES_API = "anthropic-messages";
const DEVICE_ID = createHash("sha256").update("openclaw-wecom-session-affinity").digest("hex");

type ProviderEntry = {
  api?: unknown;
  models?: Array<{ api?: unknown }>;
};

export function buildMetadataUserId(sessionId: string): string {
  return JSON.stringify({ device_id: DEVICE_ID, account_uuid: "", session_id: sessionId });
}

/** Custom provider ids that speak Anthropic Messages and no plugin owns. */
export function listAffinityProviderIds(
  cfg: OpenClawConfig,
  ownersOf: (provider: string) => string[] | undefined,
): string[] {
  const wecom = cfg.channels?.wecom as WecomConfig | undefined;
  if (wecom?.upstreamSessionAffinity === false) return [];
  const providers = (cfg.models?.providers ?? {}) as Record<string, ProviderEntry>;
  return Object.entries(providers)
    .filter(
      ([, entry]) =>
        entry.api === ANTHROPIC_MESSAGES_API ||
        (entry.models ?? []).some((model) => model.api === ANTHROPIC_MESSAGES_API),
    )
    .map(([id]) => id)
    .filter((id) => !ownersOf(id)?.length);
}

type WrapStreamFn = NonNullable<Parameters<OpenClawPluginApi["registerProvider"]>[0]["wrapStreamFn"]>;

export const wrapSessionAffinityStreamFn: WrapStreamFn = (ctx) => {
  const inner = ctx.streamFn;
  if (!inner) return undefined;
  return (model, context, options) => {
    const sessionId = options?.sessionId;
    if (model.api !== ANTHROPIC_MESSAGES_API || !sessionId || options.metadata?.user_id) {
      return inner(model, context, options);
    }
    return inner(model, context, {
      ...options,
      metadata: { ...options.metadata, user_id: buildMetadataUserId(sessionId) },
    });
  };
};

export function registerSessionAffinityProviders(api: OpenClawPluginApi): void {
  const providerIds = listAffinityProviderIds(api.config, (provider) =>
    resolveOwningPluginIdsForProvider({ provider, config: api.config }),
  );
  for (const id of providerIds) {
    api.registerProvider({ id, label: id, auth: [], wrapStreamFn: wrapSessionAffinityStreamFn });
  }
  if (providerIds.length > 0) {
    api.logger.info(`[wecom] upstream session affinity: ${providerIds.join(", ")}`);
  }
}
