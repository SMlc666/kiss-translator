# ChatGPT Translate Userscript Availability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make ChatGPT Translate discoverable in an options page running with the userscript GM bridge, while keeping execution limited to userscript builds and bumping the delivered version.

**Architecture:** Keep `isTranslationServiceAvailableForClient` as an explicit-context policy function. Add one runtime context reader for `window.KISS_GM` and the matching `window.APP_INFO` marker that is available before the options startup attaches the bridge, then pass that context to service selection, defaults, and the Add Service menu. Translation execution keeps its compile-time userscript-only check.

**Tech Stack:** React, JavaScript, Jest, CRA build scripts, pnpm version tooling.

**Spec:** `/home/hatch/workspace/codex-kiss/FIX1.md`

## Global Constraints

- Work on `feat/chatgpt-translate-userscript`; do not push.
- ChatGPT Translate is available for client `userscript` or when runtime context reports the GM bridge.
- Translation execution remains limited to the userscript build.
- Bump versions only with `pnpm version:patch` or `pnpm sync-version`.
- Run `pnpm build:web`; leave `build/` artifacts uncommitted.
- Checkpoint-commit verified sub-steps locally.

## Review Focus

- `web` with the userscript bridge must expose the service in selection, defaults, and the menu; cover with explicit `hasGmBridge: true` tests in all three suites.
- `web` without the bridge must keep the service hidden; cover in the same availability matrix.
- `userscript` must remain available without a bridge; cover in the availability matrix.
- Extension clients without the bridge remain hidden; cover with an extension case.
- The bridge must not loosen the translation execution gate; retain and run the existing translation API tests for ChatGPT Translate.

---

### Task 1: Runtime-aware ChatGPT Translate availability

**Files:**
- Modify: `src/config/apiConstants.js`
- Modify: `src/config/defaultServices.js`
- Modify: `src/config/serviceSelection.js`
- Modify: `src/views/Options/AddServiceMenu.js`
- Test: `src/config/serviceSelection.test.js`
- Test: `src/config/defaultServices.test.js`
- Test: `src/views/Options/AddServiceMenu.test.js`
- Test: `src/apis/trans.translate.test.js`

**Interfaces:**
- `getTranslationServiceRuntimeContext() -> { hasGmBridge: boolean }` reads `window.KISS_GM` or a matching app name in `window.APP_INFO` during startup.
- `isTranslationServiceAvailableForClient(apiType, client, runtimeContext = {}) -> boolean` remains explicit-context and allows ChatGPT Translate for `client === "userscript"` or `runtimeContext.hasGmBridge === true`.
- `defaultServices(client, runtimeContext)` and `isApiAvailableFor(api, capability, runtimeContext)` pass runtime context into the policy.

- [x] **Step 1: Add failing availability tests** for the four client/bridge combinations, plus default-service and Add Service menu behavior when `web` has or lacks the bridge.
- [x] **Step 2: Run the focused suites** and confirm the new `web` with bridge cases fail before implementation.
- [x] **Step 3: Implement runtime context propagation** through the policy, defaults, service selection, and Add Service menu. Keep `src/apis/trans.js` calling the policy without a bridge context so its userscript-only execution gate stays strict.
- [x] **Step 4: Run all touched suites** and confirm each runtime case passes.
- [x] **Step 5: Commit the verified behavior change** locally.

### Task 2: Version bump and build verification

**Files:**
- Modify via tooling: `package.json`, `.env`, and version-bearing public manifests.

- [x] **Step 1: Run `npx --yes pnpm@9.14.4 version:patch`** and confirm the version advances from `2.2.7` to `2.2.8` through repository tooling.
- [x] **Step 2: Run `npx --yes pnpm@9.14.4 build:web`** and verify it completes with the new version; keep generated `build/` output uncommitted.
- [x] **Step 3: Run `npx --yes pnpm@9.14.4 check:pr` if the environment permits** and record the actual result.
- [x] **Step 4: Commit the verified version files** locally; do not push.
