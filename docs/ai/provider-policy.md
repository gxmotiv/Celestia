# Celestia AI provider policy

## Selection

Celestia uses exactly one provider for a request. Set the server-side environment variable:

- `CELESTIA_AI_PROVIDER=freemodel`
- `CELESTIA_AI_PROVIDER=nararouter`
- `CELESTIA_AI_PROVIDER=gemini`

If the variable is unset, the safe default is `freemodel`. This preserves the previous primary provider but intentionally does not fall through to another provider.

The selected provider must have its matching server-side key configured:

| Provider | Required secret |
|---|---|
| FreeModel | `FREEMODEL_API_KEY` |
| NaraRouter | `NARAROUTER_API_KEY` |
| Gemini | `GEMINI_API_KEY` |

If the selected provider's key is absent, the request fails clearly. Celestia does not silently select another provider.

## Request and token policy

- One selected provider call per consultation attempt.
- No automatic cross-provider fallback.
- No automatic model substitution after a model-not-found response.
- No automatic retry after network, quota, authentication or server errors.
- Default output-token limit: 2,048.
- Hard output-token ceiling: 4,096.
- Usage metadata is returned only when the provider supplies it.
- Provider/model names and usage are not proof of a zero-cost request; account quota and provider billing terms remain authoritative.

## Deployment migration warning

Before deploying a version that uses this policy, verify which provider key is actually configured in the target runtime and set `CELESTIA_AI_PROVIDER` to that provider. For example, a deployment with only `NARAROUTER_API_KEY` configured must explicitly set `CELESTIA_AI_PROVIDER=nararouter`; otherwise the default FreeModel selection will return a configuration error and the API route may show its local fallback.

Do not add, print, commit or expose API keys in source code, issues, build logs or client-side configuration. Provider selection is not a secret; provider keys are.

## Verification

Offline tests cover provider allowlisting, default selection and output-token clamping. CI does not make live provider requests. A provider integration smoke test must be a separately authorised action because it can consume quota or incur cost.

## Runtime enablement and failure diagnosis (2026-12-12)

### The first gate is disabled by default

`lib/ai/providerPolicy.ts::isCelestiaAIEnabled` returns true only when the trimmed, lower-cased value of `CELESTIA_AI_ENABLED` is exactly `true`. An unset value, `false`, or any other string disables outbound model requests. `lib/ai/generateText.ts::generateCelestiaText` checks this gate **before** provider selection or API-key lookup.

This is intentional safe-default behavior. A configured API key alone does not enable AI.

### Provider selection is a separate second gate

If the enable flag is true, `CELESTIA_AI_PROVIDER` is resolved. If it is unset, the code defaults to `freemodel`. Therefore, configuring only `NARAROUTER_API_KEY` is insufficient: set `CELESTIA_AI_PROVIDER=nararouter` as well. The selected provider's corresponding key must exist in the server runtime.

### Current Cloudflare configuration mismatch

At the audited PR head, `wrangler.jsonc` declares `nodejs_compat` and compatibility date `2026-11-17`, but does not define `CELESTIA_AI_ENABLED` or `CELESTIA_AI_PROVIDER` under Worker vars. The checked-in `.github/workflows/deploy-cloudflare.yml` manual deployment job checks and uploads `NARAROUTER_API_KEY`, but does not configure either non-secret runtime variable. If the Worker has not been configured separately in the Cloudflare dashboard, the default behavior is therefore: AI disabled; and, after enabling it without selecting a provider, FreeModel selected by default.

Cloudflare documents `process.env` population for Workers with Node.js compatibility (enabled by default for compatibility dates on or after 2025-04-01). The current compatibility date is later than that threshold. This audit does not inspect the live Worker configuration or secret values, so it cannot establish what is currently configured in a deployed account.

For an explicitly approved NaraRouter deployment, the intended configuration is:
- Non-secret runtime variable: `CELESTIA_AI_ENABLED=true`
- Non-secret runtime variable: `CELESTIA_AI_PROVIDER=nararouter`
- Server-side Worker secret: `NARAROUTER_API_KEY`

For local development, use private local environment configuration (for example, `.env.local`) and restart the Next.js development server after changing it. Never commit the key or paste it into chat, source files, PR comments or logs. Do not enable outbound requests until the operator has deliberately approved provider usage and checked the applicable quota/cost terms.

### Why the interface can show a response when AI did not run

`app/api/consultation/route/route.ts` is deliberately routing-only: it does not call a provider. The Master Oracle and AI-reading routes call `prepareConsultationRoute` first; partial or planned desks/specialties are blocked before generation. The capability gate is intentional and means many cross-system, relationship, psychology, Jaimini, KP, BaZi and timing requests will not reach an LLM until their methods are ready.

When the Master Oracle provider call throws, `app/api/astrology/master-oracle/route.ts` returns a local data-only response with `isAiGenerated: false` and `provider: "local-fallback"` (HTTP success alone is not proof that a model generated the answer). The AI-reading route has a similar local fallback. Check the response's `isAiGenerated` and `provider` fields, not only whether the request returned HTTP 200.

### Exa is not currently a Celestia provider

The current provider type and dispatch in `lib/ai/providerPolicy.ts` and `lib/ai/generateText.ts` support only FreeModel, NaraRouter and Gemini. Exa is not wired into Celestia's provider selector. The Exa app connected to this ChatGPT conversation is a separate research tool and does not configure the Celestia Worker. Exa's official API provides web Search and an Answer endpoint (including an OpenAI-compatible interface), but integrating it would require a deliberate new adapter, separate server-side credential/configuration, updated provider policy and offline tests. It is not an automatic fallback and was not called as a model provider during this audit.

### Official runtime references

- [Cloudflare Workers environment variables](https://developers.cloudflare.com/workers/configuration/environment-variables/)
- [Cloudflare Workers `process.env`](https://developers.cloudflare.com/workers/runtime-apis/nodejs/process/)
- [Cloudflare Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- [OpenNext Cloudflare environment variables](https://opennext.js.org/cloudflare/howtos/env-vars)
- [Exa Search API](https://exa.ai/docs/search/quickstart)
- [Exa Answer API](https://exa.ai/docs/reference/answer)

No live provider calls, key reads, secret changes, deployment or production configuration changes were made in this audit.
