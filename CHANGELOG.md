# Changelog

## [3.1.0](https://github.com/AI-by-design/primitiv/compare/v3.0.1...v3.1.0) (2026-12-08)


### Features

* report scoped Markdown guides and repository-relative definitions ([#169](https://github.com/AI-by-design/primitiv/issues/169)) ([b71c782](https://github.com/AI-by-design/primitiv/commit/b71c7822dec9cbcd4fe04c2e1309107012d4a154))

## [3.0.1](https://github.com/AI-by-design/primitiv/compare/v3.0.0...v3.0.1) (2026-12-02)


### Bug Fixes

* **deps:** upgrade glob to bound ignore pattern expansion ([#167](https://github.com/AI-by-design/primitiv/issues/167)) ([ffa116b](https://github.com/AI-by-design/primitiv/commit/ffa116b258fe36fa2dfbf96ee8f001b256ffc064))

## [3.0.0](https://github.com/AI-by-design/primitiv/compare/v2.21.2...v3.0.0) (2026-12-02)


### ⚠ BREAKING CHANGES

* Contract format 0.4.0 allows null in Token.value and Token.modes when Figma reports an alias whose target cannot be resolved.

### Bug Fixes

* preserve Figma variable alias bindings ([#165](https://github.com/AI-by-design/primitiv/issues/165)) ([1c3709e](https://github.com/AI-by-design/primitiv/commit/1c3709e50e80ef0a8591ca6ac2e7935d668d2f15))

## [2.21.2](https://github.com/AI-by-design/primitiv/compare/v2.21.1...v2.21.2) (2026-10-20)


### Bug Fixes

* avoid quadratic regex in discovery snapshot roots ([#162](https://github.com/AI-by-design/primitiv/issues/162)) ([1af25d6](https://github.com/AI-by-design/primitiv/commit/1af25d60bab64cccb971409f5ca023d3b75d97f2))

## [2.21.1](https://github.com/AI-by-design/primitiv/compare/v2.21.0...v2.21.1) (2026-10-14)


### Bug Fixes

* honor literal directory ignores across source scans ([#160](https://github.com/AI-by-design/primitiv/issues/160)) ([d151d22](https://github.com/AI-by-design/primitiv/commit/d151d22aeef31f788c36800bae84701ee2de0bae))

## [2.21.0](https://github.com/AI-by-design/primitiv/compare/v2.20.0...v2.21.0) (2026-10-09)


### Features

* add opt-in JSON configuration loading ([#154](https://github.com/AI-by-design/primitiv/issues/154)) ([c607dde](https://github.com/AI-by-design/primitiv/commit/c607dde4f7ead6a0b9be7643d9f4175eed0a5b00))

## [2.20.0](https://github.com/AI-by-design/primitiv/compare/v2.19.1...v2.20.0) (2026-10-07)


### Features

* add component discovery query foundation ([#152](https://github.com/AI-by-design/primitiv/issues/152)) ([2df1ac2](https://github.com/AI-by-design/primitiv/commit/2df1ac28597b25383f3b74bf25371c2f7eb3ea5d))
* add optional component guidance schemas ([#149](https://github.com/AI-by-design/primitiv/issues/149)) ([168dc5f](https://github.com/AI-by-design/primitiv/commit/168dc5f6418d7f81233e565c1645a73d90875f48))
* ingest component guidance and verify freshness ([#151](https://github.com/AI-by-design/primitiv/issues/151)) ([1fad67c](https://github.com/AI-by-design/primitiv/commit/1fad67c188f96f36bf8fbfbf97ef23511fe673f2))

## [2.19.1](https://github.com/AI-by-design/primitiv/compare/v2.19.0...v2.19.1) (2026-10-03)


### Bug Fixes

* preserve rationale precedence after component binding ([#147](https://github.com/AI-by-design/primitiv/issues/147)) ([f96079c](https://github.com/AI-by-design/primitiv/commit/f96079ca27271cf112870e48ff687a57547a2db0))

## [2.19.0](https://github.com/AI-by-design/primitiv/compare/v2.18.0...v2.19.0) (2026-09-09)


### Features

* detect component API drift during verification ([#145](https://github.com/AI-by-design/primitiv/issues/145)) ([a0d485d](https://github.com/AI-by-design/primitiv/commit/a0d485d647524f1087e87ad2826696692188306f))
* explain incomplete component comparisons ([#143](https://github.com/AI-by-design/primitiv/issues/143)) ([a00ea4f](https://github.com/AI-by-design/primitiv/commit/a00ea4f01864f31650f70f9f76b46d40afe9f7d6))
* validate local component usage against declared domains ([#144](https://github.com/AI-by-design/primitiv/issues/144)) ([88f85a8](https://github.com/AI-by-design/primitiv/commit/88f85a857e2e833dd8403cae1e0b54cc51d7ea0d))

## [2.18.0](https://github.com/AI-by-design/primitiv/compare/v2.17.0...v2.18.0) (2026-09-04)


### Features

* add component reconciliation foundations ([#139](https://github.com/AI-by-design/primitiv/issues/139)) ([142cb14](https://github.com/AI-by-design/primitiv/commit/142cb148bf3093eeb7aa895e9a9e9b680686d9eb))
* expose component conflict projections ([#141](https://github.com/AI-by-design/primitiv/issues/141)) ([2b4dd1b](https://github.com/AI-by-design/primitiv/commit/2b4dd1b244865def835b64ad0a3f1f6d2d9d7986))
* reconcile component fields ([#140](https://github.com/AI-by-design/primitiv/issues/140)) ([a55ab65](https://github.com/AI-by-design/primitiv/commit/a55ab65702aeb895fd091450be238167c0c99eda))

## [2.17.0](https://github.com/AI-by-design/primitiv/compare/v2.16.0...v2.17.0) (2026-08-31)


### Features

* harden Storybook component identity ([#136](https://github.com/AI-by-design/primitiv/issues/136)) ([ba83c90](https://github.com/AI-by-design/primitiv/commit/ba83c900d14afc51af52e229d167a6c7cd6ad08c))

## [2.16.0](https://github.com/AI-by-design/primitiv/compare/v2.15.0...v2.16.0) (2026-08-27)


### Features

* extract Figma component API evidence ([#134](https://github.com/AI-by-design/primitiv/issues/134)) ([b334797](https://github.com/AI-by-design/primitiv/commit/b33479719f31b1c4bc07dc77f0ec915cc75d82cb))

## [2.15.0](https://github.com/AI-by-design/primitiv/compare/v2.14.0...v2.15.0) (2026-08-25)


### Features

* expose component API evidence through MCP ([#132](https://github.com/AI-by-design/primitiv/issues/132)) ([0af39ea](https://github.com/AI-by-design/primitiv/commit/0af39ea7c9246c39424a59d55040c0dc6aa82d34))

## [2.14.0](https://github.com/AI-by-design/primitiv/compare/v2.13.0...v2.14.0) (2026-08-25)


### Features

* capture observed component props ([#130](https://github.com/AI-by-design/primitiv/issues/130)) ([4d3c22e](https://github.com/AI-by-design/primitiv/commit/4d3c22e54463be036ebf8d3463e54c8eb8df2175))

## [2.13.0](https://github.com/AI-by-design/primitiv/compare/v2.12.0...v2.13.0) (2026-08-25)


### Features

* resolve imported and composed component props ([#127](https://github.com/AI-by-design/primitiv/issues/127)) ([2f20394](https://github.com/AI-by-design/primitiv/commit/2f203948b55b1d7b46373f94ab76b6a86c4c22ae))

## [2.12.0](https://github.com/AI-by-design/primitiv/compare/v2.11.0...v2.12.0) (2026-08-24)


### Features

* extract component prop values and defaults ([#125](https://github.com/AI-by-design/primitiv/issues/125)) ([0892b3c](https://github.com/AI-by-design/primitiv/commit/0892b3c3a5017fb640bbe1bb9157e0cdca3ab890))

## [2.11.0](https://github.com/AI-by-design/primitiv/compare/v2.10.0...v2.11.0) (2026-08-24)


### Features

* detect component relationship drift ([#123](https://github.com/AI-by-design/primitiv/issues/123)) ([9cf7e32](https://github.com/AI-by-design/primitiv/commit/9cf7e32e5afba4646bbc238344bbc7a7e06ea8dc))
* expose MCP relationship projections ([#124](https://github.com/AI-by-design/primitiv/issues/124)) ([f8aee90](https://github.com/AI-by-design/primitiv/commit/f8aee90cb2767471bb895a3afa51bf3e0c972e1c))

## [2.10.0](https://github.com/AI-by-design/primitiv/compare/v2.9.0...v2.10.0) (2026-08-22)


### Features

* add component relationship facts ([#119](https://github.com/AI-by-design/primitiv/issues/119)) ([fe68a7a](https://github.com/AI-by-design/primitiv/commit/fe68a7aa5f196c8886992b32c437921e217e98a0))

## [2.9.0](https://github.com/AI-by-design/primitiv/compare/v2.8.1...v2.9.0) (2026-08-18)


### Features

* **api:** export token value equivalence ([#110](https://github.com/AI-by-design/primitiv/issues/110)) ([71bb178](https://github.com/AI-by-design/primitiv/commit/71bb178fac9df76dc158f0c217d8d3ff64779ea0))


### Bug Fixes

* remove polynomial regex backtracking ([#113](https://github.com/AI-by-design/primitiv/issues/113)) ([b498a61](https://github.com/AI-by-design/primitiv/commit/b498a6142b899bcf045811d83b367a737232c0a5))

## [2.8.1](https://github.com/AI-by-design/primitiv/compare/v2.8.0...v2.8.1) (2026-08-13)


### Bug Fixes

* harden verify contract boundary ([#106](https://github.com/AI-by-design/primitiv/issues/106)) ([b4abbd9](https://github.com/AI-by-design/primitiv/commit/b4abbd993a5b878cb26b1f29bc8f2a3b5ca658e8))

## [2.8.0](https://github.com/AI-by-design/primitiv/compare/v2.7.0...v2.8.0) (2026-08-05)


### Features

* **figma:** support explicit stable-key mappings ([#101](https://github.com/AI-by-design/primitiv/issues/101)) ([dac1887](https://github.com/AI-by-design/primitiv/commit/dac1887e41420ae2791e2c5b6a13a164123376b9))


### Bug Fixes

* **contract:** stabilise inferred rule metadata ([#102](https://github.com/AI-by-design/primitiv/issues/102)) ([03268b3](https://github.com/AI-by-design/primitiv/commit/03268b3766fa4937226f226b1d2adb5c09a808da))
* **init:** keep setup project-scoped ([#98](https://github.com/AI-by-design/primitiv/issues/98)) ([de944b9](https://github.com/AI-by-design/primitiv/commit/de944b9c1c3600a1bd50b23571929b0bbcc3bc24))
* **mcp:** mark query tools read-only ([#103](https://github.com/AI-by-design/primitiv/issues/103)) ([51ceb23](https://github.com/AI-by-design/primitiv/commit/51ceb230db5ea0d57dbd4e05c7ec27327dde5dca))
* **storybook:** bound manifest requests ([#97](https://github.com/AI-by-design/primitiv/issues/97)) ([fbdb5d8](https://github.com/AI-by-design/primitiv/commit/fbdb5d858fe7a070e1c7a8f904bf48f92393ae29))

## [2.7.0](https://github.com/AI-by-design/primitiv/compare/v2.6.0...v2.7.0) (2026-08-05)


### Features

* **figma:** reconcile named modes with provenance ([#95](https://github.com/AI-by-design/primitiv/issues/95)) ([44f4b8e](https://github.com/AI-by-design/primitiv/commit/44f4b8e298117f352a0254d4b9b4baab6fce98dc))


### Bug Fixes

* compare provably equivalent token values ([#93](https://github.com/AI-by-design/primitiv/issues/93)) ([1ed9cd1](https://github.com/AI-by-design/primitiv/commit/1ed9cd150966483be71af86a3409e45721e39d1c))
* **figma:** preserve floats and bound requests ([#94](https://github.com/AI-by-design/primitiv/issues/94)) ([f419a2f](https://github.com/AI-by-design/primitiv/commit/f419a2f86091f5446535fe0fdeeef48dab0cd1ff))

## [2.6.0](https://github.com/AI-by-design/primitiv/compare/v2.5.3...v2.6.0) (2026-08-03)


### Features

* **cli:** add --version ([#89](https://github.com/AI-by-design/primitiv/issues/89)) ([8cca268](https://github.com/AI-by-design/primitiv/commit/8cca268379de5e14b212974540667540a15a2a24))

## [2.5.3](https://github.com/AI-by-design/primitiv/compare/v2.5.2...v2.5.3) (2026-08-03)


### Bug Fixes

* pin the image build, restore two silent tests, survive files that vanish mid-scan ([#87](https://github.com/AI-by-design/primitiv/issues/87)) ([6b258a2](https://github.com/AI-by-design/primitiv/commit/6b258a2f85a965fb64f42e6ecee71083e74550a5))

## [2.5.2](https://github.com/AI-by-design/primitiv/compare/v2.5.1...v2.5.2) (2026-08-03)


### Bug Fixes

* address the three outstanding code-scanning findings ([#84](https://github.com/AI-by-design/primitiv/issues/84)) ([5c11e32](https://github.com/AI-by-design/primitiv/commit/5c11e3249150b75ff4de34c9bc9708e2a782d001))

## [2.5.1](https://github.com/AI-by-design/primitiv/compare/v2.5.0...v2.5.1) (2026-08-03)


### Bug Fixes

* stop a directory matching a source pattern from failing the scan ([#83](https://github.com/AI-by-design/primitiv/issues/83)) ([768b065](https://github.com/AI-by-design/primitiv/commit/768b065bb1b153b6412428117550fdb39207c41e))

## [2.5.0](https://github.com/AI-by-design/primitiv/compare/v2.4.0...v2.5.0) (2026-07-16)


### Features

* **api:** export TOKEN_CATEGORIES and emptyTokenMap from package root ([#79](https://github.com/AI-by-design/primitiv/issues/79)) ([a2d265a](https://github.com/AI-by-design/primitiv/commit/a2d265a674375cb90a9894b295e8af4b0c37ac72))

## [2.4.0](https://github.com/AI-by-design/primitiv/compare/v2.3.0...v2.4.0) (2026-07-13)


### Features

* **figma:** capture publish-stable variable key in token metadata ([#77](https://github.com/AI-by-design/primitiv/issues/77)) ([aaa0490](https://github.com/AI-by-design/primitiv/commit/aaa0490734e5a69fd8ec566c7e42d7a19e28286e))

## [2.3.0](https://github.com/AI-by-design/primitiv/compare/v2.2.1...v2.3.0) (2026-07-13)


### Features

* **api:** export contract types and schema from package root ([#75](https://github.com/AI-by-design/primitiv/issues/75)) ([2a48035](https://github.com/AI-by-design/primitiv/commit/2a48035fdb396a961c6d9d635f30a229463d642d))

## [2.2.1](https://github.com/AI-by-design/primitiv/compare/v2.2.0...v2.2.1) (2026-07-10)


### Bug Fixes

* **release:** stop installing npm@latest; publish on Node 22 bundled npm ([#71](https://github.com/AI-by-design/primitiv/issues/71)) ([16302dc](https://github.com/AI-by-design/primitiv/commit/16302dcc99b11e2e03f5ad90c67e94f9f34816be))

## [2.2.0](https://github.com/AI-by-design/primitiv/compare/v2.1.3...v2.2.0) (2026-07-10)


### Features

* **scanner:** capture theme-scoped tokens as modes ([#69](https://github.com/AI-by-design/primitiv/issues/69)) ([d600101](https://github.com/AI-by-design/primitiv/commit/d6001012b50107cd92a30a0c6c101b55b4a5324b))


### Bug Fixes

* **scanner:** surface same-source token redefinitions as conflicts ([#68](https://github.com/AI-by-design/primitiv/issues/68)) ([eb68b33](https://github.com/AI-by-design/primitiv/commit/eb68b332fe963dfe730b8ffadac3282243743a99))

## [2.1.3](https://github.com/AI-by-design/primitiv/compare/v2.1.2...v2.1.3) (2026-07-06)


### Bug Fixes

* **build:** record source scan statuses and hard-fail when the source of truth can't scan ([#67](https://github.com/AI-by-design/primitiv/issues/67)) ([a632502](https://github.com/AI-by-design/primitiv/commit/a632502d8e5a3a698abbc02f1ccc5983674e2d8d))
* **build:** wire governance.onConflict so all three values take effect ([#65](https://github.com/AI-by-design/primitiv/issues/65)) ([f7c5712](https://github.com/AI-by-design/primitiv/commit/f7c571219cc5c72fcc6ae5352dca6b71f5e5fee5))

## [2.1.2](https://github.com/AI-by-design/primitiv/compare/v2.1.1...v2.1.2) (2026-07-02)


### Bug Fixes

* **mcp:** declare omittable tool args optional so no-arg calls pass validation ([#63](https://github.com/AI-by-design/primitiv/issues/63)) ([9b03cd3](https://github.com/AI-by-design/primitiv/commit/9b03cd34015b6208a3f044c7868e1d8fd944fd94))

## [2.1.1](https://github.com/AI-by-design/primitiv/compare/v2.1.0...v2.1.1) (2026-06-30)


### Bug Fixes

* **init:** harden init against bad input and unsafe codex wiring ([1ab6aa1](https://github.com/AI-by-design/primitiv/commit/1ab6aa18c40c6093d2486b142973c58a32f11cf1))
* **scanner:** resolve component props per-component, not from the first Props block ([419ebce](https://github.com/AI-by-design/primitiv/commit/419ebcefd33dad5926a45cfda47b571ad89de3cc))
* validate config and contract at trust boundaries with zod ([c3e773b](https://github.com/AI-by-design/primitiv/commit/c3e773b0da247d262ff36d6d7813f2db470d4f5b))

## [2.1.0](https://github.com/AI-by-design/primitiv/compare/v2.0.0...v2.1.0) (2026-06-24)


### Features

* **contract:** single source of truth for token categories ([ebeeabe](https://github.com/AI-by-design/primitiv/commit/ebeeabe57eb5ff24e5a0f71240db84d735508279))
* **contract:** single source of truth for token categories ([7dbc29f](https://github.com/AI-by-design/primitiv/commit/7dbc29f3f1d54cc9a64966027295d41cb310ff87))

## [2.0.0](https://github.com/AI-by-design/primitiv/compare/v1.12.0...v2.0.0) (2026-06-15)


### ⚠ BREAKING CHANGES

* **mcp:** component contract keys moved from bare name to path-qualified id (contract version 0.2.0 -> 0.3.0), first shipped in 1.12.0. 2.0.0 re-releases it with the correct major version. The first rebuild reports a one-time informative re-key diff; the MCP server reads pre-0.3 contracts via a derived name index.

### Features

* **mcp:** surface contract schema version in get_design_context ([a1d7fe0](https://github.com/AI-by-design/primitiv/commit/a1d7fe054480f8605eaac900c3cfb9dde82bb77a))
* **mcp:** surface contract schema version in get_design_context ([93a94d1](https://github.com/AI-by-design/primitiv/commit/93a94d1938a8c8a317e2f950d85eb3ab71fcc7ff))

## [1.12.0](https://github.com/AI-by-design/primitiv/compare/v1.11.0...v1.12.0) (2026-06-15)


### Features

* **contract:** path-qualified component identity + governed resolution ([45bfa27](https://github.com/AI-by-design/primitiv/commit/45bfa27e95d5d89645a4b992de9e891feb2c589b))
* **contract:** path-qualified component identity + governed resolution ([16e1f19](https://github.com/AI-by-design/primitiv/commit/16e1f192ef6663c3e6b78d4c58772e6efb1425fa))

## [1.11.0](https://github.com/AI-by-design/primitiv/compare/v1.10.0...v1.11.0) (2026-06-09)


### Features

* **init:** rewrite build-component skill with reuse + token ladders ([1c7575a](https://github.com/AI-by-design/primitiv/commit/1c7575aa1952b86dd38558b34ca63dee7b2fabb6))
* **init:** rewrite build-component skill with reuse + token ladders ([19befaa](https://github.com/AI-by-design/primitiv/commit/19befaa4e8193fd0ec71be4e73edc982f112d945))

## [1.10.0](https://github.com/AI-by-design/primitiv/compare/v1.9.0...v1.10.0) (2026-06-05)


### Features

* **scanner:** AST token extraction + CSS selector-scope split ([03f699f](https://github.com/AI-by-design/primitiv/commit/03f699fabda7b9693b1208614a839218a06e9fc3))
* **scanner:** AST-based component detection + classification ([936b1e9](https://github.com/AI-by-design/primitiv/commit/936b1e9a79d5804c8ab641ab6b27eda2931e1397))
* **scanner:** AST-based extraction (Phases 1–3 — components, TS tokens, CSS scope) ([762ca5c](https://github.com/AI-by-design/primitiv/commit/762ca5c261bc957a8b2fa1e1c8811d3d891b8c39))

## [1.9.0](https://github.com/AI-by-design/primitiv/compare/v1.8.1...v1.9.0) (2026-06-05)


### Features

* **scanner:** expand token taxonomy, capture all components per file, surface collisions ([f3faa61](https://github.com/AI-by-design/primitiv/commit/f3faa616cd45f696bcaa41de7cf2250e62a64b60))
* **scanner:** expand token taxonomy, capture all components per file, surface collisions ([db4074d](https://github.com/AI-by-design/primitiv/commit/db4074d8945e42a7196951141345bc4691833bc3))

## [1.8.1](https://github.com/AI-by-design/primitiv/compare/v1.8.0...v1.8.1) (2026-06-03)


### Bug Fixes

* **mcp:** align inferred-rule categories with token vocabulary ([3479c04](https://github.com/AI-by-design/primitiv/commit/3479c048658cca022ff8418f6cc74ce47cf9a77d))
* **mcp:** align inferred-rule categories with token vocabulary ([b30cda2](https://github.com/AI-by-design/primitiv/commit/b30cda262865e8c857b8fcc3fe44efd7ed9978ee))

## [1.8.0](https://github.com/AI-by-design/primitiv/compare/v1.7.1...v1.8.0) (2026-05-26)


### Features

* **init:** scope /primitiv-setup Bash via skill frontmatter ([1b0083d](https://github.com/AI-by-design/primitiv/commit/1b0083d81dcac9d5953c7db20460e657759ec702))
* **init:** scope /primitiv-setup Bash via skill frontmatter ([f2f536d](https://github.com/AI-by-design/primitiv/commit/f2f536df35581d50bc8dc09eed74fb11dd41c53b))

## [1.7.1](https://github.com/AI-by-design/primitiv/compare/v1.7.0...v1.7.1) (2026-05-22)


### Bug Fixes

* **license:** restore canonical Apache-2.0 layout for GitHub detection ([ee09ae1](https://github.com/AI-by-design/primitiv/commit/ee09ae1ae5b50e3945d3ec846571266f256fbe51))

## [1.7.0](https://github.com/AI-by-design/primitiv/compare/v1.6.0...v1.7.0) (2026-05-19)


### Features

* structured cold-install path via /primitiv-setup ([2047f02](https://github.com/AI-by-design/primitiv/commit/2047f0265fe76fa868b9dfe32421c8722ef870e5))
* structured cold-install path via /primitiv-setup ([529bc2f](https://github.com/AI-by-design/primitiv/commit/529bc2f195f567cd1cd25eb7d8bf4c3fc9cf3652))

## [1.6.0](https://github.com/AI-by-design/primitiv/compare/v1.5.2...v1.6.0) (2026-05-08)


### Features

* **init:** broaden framework detection beyond next/vite/react ([5c98c43](https://github.com/AI-by-design/primitiv/commit/5c98c436a2a41513e74f514902104167510ce3b0))
* token-misuse detection + init AGENTS/CLAUDE and framework fixes ([66f9919](https://github.com/AI-by-design/primitiv/commit/66f991932b73b430e382e353ea9c3b3a2b201e30))
* token-misuse detection in verify (smart-match against contract) ([07040bd](https://github.com/AI-by-design/primitiv/commit/07040bd778868014d11dfbdd479224a44d2c8e3c))


### Bug Fixes

* **init:** write Primitiv block to both AGENTS.md and CLAUDE.md when both exist ([3794e8f](https://github.com/AI-by-design/primitiv/commit/3794e8f3c4086a53ec6388c00144e197adf30344))

## [1.5.2](https://github.com/AI-by-design/primitiv/compare/v1.5.1...v1.5.2) (2026-05-05)


### Bug Fixes

* **docker:** switch builder stage to bun, use bun.lock ([5e5d3fb](https://github.com/AI-by-design/primitiv/commit/5e5d3fb724c0557517fcce5c746d2a9e5a3ce90b))

## [1.5.1](https://github.com/AI-by-design/primitiv/compare/v1.5.0...v1.5.1) (2026-05-05)


### Bug Fixes

* correct export order in rationale and verify modules ([4c9cf6d](https://github.com/AI-by-design/primitiv/commit/4c9cf6de858558f4b37c179fc0a51bf59f15e14b))

## [1.5.0](https://github.com/AI-by-design/primitiv/compare/v1.4.0...v1.5.0) (2026-05-04)


### Features

* content-based verify + auto-install CI workflow ([445f31f](https://github.com/AI-by-design/primitiv/commit/445f31f8364154c8e2941625ab9019092f692904))

## [1.4.0](https://github.com/AI-by-design/primitiv/compare/v1.3.1...v1.4.0) (2026-04-20)


### Features

* init polish, verify CLI, rationale layer, storybook argTypes ([ad7cdb3](https://github.com/AI-by-design/primitiv/commit/ad7cdb32f67f61a9ed61b5ddf962f5bd293d7c47))
* init polish, verify CLI, rationale layer, storybook argTypes ([1ba5197](https://github.com/AI-by-design/primitiv/commit/1ba5197e66e33b9e24d476f472dd925165c98aae))
* **init:** detect package manager from lockfile for MCP runner ([5b02284](https://github.com/AI-by-design/primitiv/commit/5b02284400e3380ca03388b5a728c210ba2d2e44))

## [1.3.1](https://github.com/AI-by-design/primitiv/compare/v1.3.0...v1.3.1) (2026-04-16)


### Bug Fixes

* **tsconfig:** add explicit types array for TS 6.x compatibility ([2871a88](https://github.com/AI-by-design/primitiv/commit/2871a88a1f89a4eb3136325b926d90f74ff874eb))

## [1.3.0](https://github.com/AI-by-design/primitiv/compare/v1.2.0...v1.3.0) (2026-04-03)


### Features

* implement Figma and Storybook adapters with source provenance ([4d897a0](https://github.com/AI-by-design/primitiv/commit/4d897a02264fb9e5c45d512866ff807e3742cb77))

## [1.2.0](https://github.com/AI-by-design/primitiv/compare/v1.1.0...v1.2.0) (2026-03-24)


### Features

* add Figma and Storybook adapters to support new source types in the build process ([ebc2109](https://github.com/AI-by-design/primitiv/commit/ebc21096f1dbeda82b4129afa98c8965b1d61086))
* add sourceRoot to contract and implement warnings for contract mismatches and staleness ([b8b5f0c](https://github.com/AI-by-design/primitiv/commit/b8b5f0c73f85daf80ff2fd465a38bae16e55088a))
* enhance README and update contract handling with project-specific config paths and improved warning messages ([dc34c2c](https://github.com/AI-by-design/primitiv/commit/dc34c2c36e71412a427ed06e6ad740f28090bf86))

## [1.1.0](https://github.com/AI-by-design/primitiv/compare/v1.0.2...v1.1.0) (2026-03-18)


### Features

* add suggestedFix property to Conflict interface and implement fix message generation in ContractBuilder ([ca5d3d9](https://github.com/AI-by-design/primitiv/commit/ca5d3d9c35058a03821751be28674dceb25a9b8a))
* enhance Conflict handling by adding actionable property and updating fix message generation in ContractBuilder ([df5462f](https://github.com/AI-by-design/primitiv/commit/df5462fb0967b8d98c13650ef9fc4b145c72db6a))

## [1.0.2](https://github.com/AI-by-design/primitiv/compare/v1.0.1...v1.0.2) (2026-03-17)


### Bug Fixes

* update command argument for Primitiv server configuration ([37c70a1](https://github.com/AI-by-design/primitiv/commit/37c70a145b142fa2776b564d723a8b4692b95477))

## [1.0.1](https://github.com/AI-by-design/primitiv/compare/v1.0.0...v1.0.1) (2026-03-17)


### Bug Fixes

* publish to GitHub Packages registry ([1275743](https://github.com/AI-by-design/primitiv/commit/127574329b5ad5f933615cee150ade63a05fc93f))

## 1.0.0 (2026-03-17)


### Bug Fixes

* add npm install instructions to README ([a5dbcac](https://github.com/AI-by-design/primitiv/commit/a5dbcacbec6d3ceb12658f22aeae5c06e290d85b))
