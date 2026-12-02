import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { buildContract } from "../index"
import type { ComparisonDiagnostics, Conflict, PrimitivContract } from "../types"
import { emptyTokenMap } from "../types"
import { verify } from "./verify"

let tempDir: string

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "primitiv-verify-test-"))
})

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})

function writeConfig(
  root: string,
  patterns: string[] = ["**/*.css"],
  onConflict: "error" | "warn" | "auto-resolve" = "warn"
) {
  const body = `module.exports = {
  sources: {
    codebase: { root: ".", patterns: ${JSON.stringify(patterns)}, ignore: ["node_modules/**"] }
  },
  governance: { sourceOfTruth: "codebase", onConflict: "${onConflict}" },
  output: { path: "./primitiv.contract.json" }
}
`
  fs.writeFileSync(path.join(root, "primitiv.config.js"), body)
}

function writeContract(root: string, overrides: Partial<PrimitivContract> = {}) {
  const contract: PrimitivContract = {
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    sources: ["codebase"],
    sourceRoot: root,
    configPath: path.join(root, "primitiv.config.js"),
    tokens: emptyTokenMap(),
    components: {},
    conflicts: [],
    guidanceHealth: {
      schemaVersion: 1,
      sources: [
        {
          sourceId: "sidecar:primitiv.rationale.yml",
          selection: "default",
          readState: "absent",
          validEntries: 0,
          invalidEntries: 0,
          boundEntries: 0,
          unboundEntries: 0,
          complete: true
        }
      ],
      total: 0,
      byCode: {},
      items: [],
      truncated: false
    },
    ...overrides
  }
  fs.writeFileSync(path.join(root, "primitiv.contract.json"), JSON.stringify(contract, null, 2))
}

function rawContract(root: string): Record<string, unknown> {
  return {
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    sources: ["codebase"],
    sourceRoot: root,
    configPath: path.join(root, "primitiv.config.js"),
    tokens: emptyTokenMap(),
    components: {},
    conflicts: [],
    guidanceHealth: {
      schemaVersion: 1,
      sources: [
        {
          sourceId: "sidecar:primitiv.rationale.yml",
          selection: "default",
          readState: "absent",
          validEntries: 0,
          invalidEntries: 0,
          boundEntries: 0,
          unboundEntries: 0,
          complete: true
        }
      ],
      total: 0,
      byCode: {},
      items: [],
      truncated: false
    }
  }
}

function writeRawContract(root: string, contract: unknown): void {
  fs.writeFileSync(path.join(root, "primitiv.contract.json"), JSON.stringify(contract, null, 2))
}

function pendingConflict(name = "colors.primary"): Conflict {
  return {
    type: "token",
    name,
    sources: [
      { source: { adapter: "codebase" }, value: "#000" },
      { source: { adapter: "figma" }, value: "#fff" }
    ],
    resolution: "pending",
    actionable: true,
    suggestedFix: `Set governance.sourceOfTruth or resolve ${name} manually.`
  }
}

function comparisonDiagnostics(overrides: Partial<ComparisonDiagnostics> = {}): ComparisonDiagnostics {
  return {
    total: 1,
    truncated: false,
    byReason: { "unsupported-type-vocabulary": 1 },
    items: [
      {
        type: "could-not-compare",
        reason: "unsupported-type-vocabulary",
        name: "Button",
        adapters: ["figma"],
        componentIds: ["figma:Button"],
        fieldPath: ["props", "size", "values"]
      }
    ],
    ...overrides
  }
}

describe("verify", () => {
  test("returns missing-config (exit 3) when no config exists", async () => {
    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("missing-config")
    expect(result.exitCode).toBe(3)
  })

  test("returns missing-contract (exit 3) when config exists but contract does not", async () => {
    writeConfig(tempDir)
    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("missing-contract")
    expect(result.exitCode).toBe(3)
  })

  test("returns clean (exit 0) when contract matches a fresh rebuild", async () => {
    writeConfig(tempDir)
    writeContract(tempDir)
    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
    expect(result.drift.isStale).toBe(false)
    expect(result.drift.changes).toEqual([])
    expect(result.conflicts.pending).toBe(0)
  })

  test("warn policy reports pending conflicts without failing verify", async () => {
    writeConfig(tempDir)
    writeContract(tempDir, { conflicts: [pendingConflict()] })
    const result = await verify(undefined, { cwd: tempDir, fast: true })
    expect(result.status).toBe("unresolved-conflicts")
    expect(result.exitCode).toBe(0)
    expect(result.conflicts.pending).toBe(1)
    expect(result.messages.some((message) => message.startsWith("! 1 pending conflict"))).toBe(true)
  })

  test("escapes control characters in conflict messages", async () => {
    writeConfig(tempDir)
    const conflict = pendingConflict("\u001b[31mButton\nsize")
    conflict.fieldPath = ["props", "size", "default"]
    conflict.suggestedFix = "Review\rthis evidence."
    writeContract(tempDir, { conflicts: [conflict] })

    const result = await verify(undefined, { cwd: tempDir, fast: true })
    const rendered = result.messages.join("\n")
    expect(rendered).not.toContain("\u001b")
    expect(rendered).not.toContain("\r")
    expect(rendered).toContain("\\u{001b}")
    expect(rendered).toContain("\\u{000d}")
  })

  test.each([
    ["error", 2],
    ["warn", 0],
    ["auto-resolve", 0]
  ] as const)("pending conflicts follow governance.onConflict=%s by default", async (onConflict, exitCode) => {
    writeConfig(tempDir, ["**/*.css"], onConflict)
    writeContract(tempDir, { conflicts: [pendingConflict()] })
    const result = await verify(undefined, { cwd: tempDir, fast: true })
    expect(result.status).toBe("unresolved-conflicts")
    expect(result.exitCode).toBe(exitCode)
    expect(result.conflicts).toEqual({ total: 1, pending: 1 })
  })

  test("--strict escalates pending conflicts regardless of governance policy", async () => {
    writeConfig(tempDir, ["**/*.css"], "auto-resolve")
    writeContract(tempDir, { conflicts: [pendingConflict()] })
    const result = await verify(undefined, { cwd: tempDir, strict: true, fast: true })
    expect(result.status).toBe("unresolved-conflicts")
    expect(result.exitCode).toBe(2)
  })

  test("normal verification governs freshly rebuilt conflicts while --fast keeps saved findings", async () => {
    writeConfig(tempDir, ["**/*.css"], "error")
    fs.writeFileSync(path.join(tempDir, "a.css"), `:root { --color-primary: #000; }`)
    fs.writeFileSync(path.join(tempDir, "b.css"), `:root { --color-primary: #fff; }`)
    writeContract(tempDir)

    const normal = await verify(undefined, { cwd: tempDir })
    expect(normal.status).toBe("unresolved-conflicts")
    expect(normal.exitCode).toBe(2)
    expect(normal.conflicts).toEqual({ total: 1, pending: 1 })

    const fast = await verify(undefined, { cwd: tempDir, fast: true })
    expect(fast.conflicts).toEqual({ total: 0, pending: 0 })
    expect(fast.status).toBe("clean")
  })

  test("normal verification does not retain a saved conflict that the fresh scan cannot prove", async () => {
    writeConfig(tempDir)
    writeContract(tempDir, { conflicts: [pendingConflict()] })

    const normal = await verify(undefined, { cwd: tempDir })
    expect(normal.conflicts).toEqual({ total: 0, pending: 0 })
    expect(normal.messages.join("\n")).not.toContain("resolved")

    const fast = await verify(undefined, { cwd: tempDir, fast: true })
    expect(fast.conflicts).toEqual({ total: 1, pending: 1 })
  })

  test("returns stale (exit 1) when a token in source is missing from the contract", async () => {
    fs.writeFileSync(path.join(tempDir, "styles.css"), ":root { --color-primary: oklch(0.5 0.2 260); }")
    writeConfig(tempDir)
    // Contract has no tokens — a fresh rebuild will find color-primary in the CSS,
    // so the structural diff will report it as added.
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("stale")
    expect(result.exitCode).toBe(1)
    expect(result.drift.isStale).toBe(true)
    expect(result.drift.changes.some((c) => c.includes("color-primary"))).toBe(true)
  })

  test("stale message identifies the specific token that drifted", async () => {
    fs.writeFileSync(path.join(tempDir, "styles.css"), ":root { --color-warning: oklch(0.7 0.18 60); }")
    writeConfig(tempDir)
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toContain("token added: colors.color-warning")
  })

  test("a changed theme-mode value is reported as drift even when the default is unchanged", async () => {
    fs.writeFileSync(
      path.join(tempDir, "styles.css"),
      `:root { --color-bg: #ffffff; }
.dark { --color-bg: #000000; }`
    )
    writeConfig(tempDir)
    // Committed contract has the same default but a STALE dark-mode value.
    const tokens = emptyTokenMap()
    tokens.colors["color-bg"] = {
      name: "color-bg",
      value: "#ffffff",
      source: { adapter: "codebase", file: "styles.css", line: 1 },
      modes: { dark: "#111111" }
    }
    writeContract(tempDir, { tokens })

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("stale")
    expect(result.drift.changes).toContain("token mode changed: colors.color-bg (dark: #111111 → #000000)")
  })

  test("resolution and binding drift remain distinct from literal value drift", async () => {
    fs.writeFileSync(
      path.join(tempDir, "styles.css"),
      `:root { --color-bg: #ffffff; }
.dark { --color-bg: #000000; }`
    )
    writeConfig(tempDir)
    const tokens = emptyTokenMap()
    const source = { adapter: "figma" as const, metadata: { variableAlias: { id: "VariableID:unavailable" } } }
    tokens.colors["color-bg"] = {
      name: "color-bg",
      value: null,
      source,
      modes: { dark: null, dim: null },
      modeSources: { dark: source, dim: source }
    }
    writeContract(tempDir, { tokens })

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("stale")
    expect(result.drift.changes).toEqual([
      "token alias binding changed: colors.color-bg",
      "token value resolution changed: colors.color-bg (resolved)",
      "token alias binding changed: colors.color-bg (dark)",
      "token value resolution changed: colors.color-bg (dark) (resolved)",
      "token mode removed: colors.color-bg (dim)"
    ])
  })

  test("verify detects an alias binding at the same value and loss of resolution at the same binding", async () => {
    fs.writeFileSync(
      path.join(tempDir, "primitiv.config.js"),
      `module.exports = {
      sources: { figma: { token: "test-token", fileId: "demo-file" } },
      governance: { sourceOfTruth: "figma", onConflict: "warn" },
      output: { path: "./primitiv.contract.json" }
    }`
    )
    const white = { r: 1, g: 1, b: 1, a: 1 }
    const alias = (id: string) => ({ type: "VARIABLE_ALIAS", id })
    const color = (id: string, valuesByMode: Record<string, unknown>) => ({
      id,
      key: `key-${id}`,
      name: `color/${id}`,
      resolvedType: "COLOR",
      variableCollectionId: "palette",
      valuesByMode
    })
    let variables = {
      brand: color("brand", { light: white, dark: alias("dark") }),
      light: color("light", { light: white }),
      dark: color("dark", { light: white, dark: white })
    }
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : input.toString()
      if (url.endsWith("/component_sets")) return Response.json({ meta: { component_sets: [] } })
      if (url.endsWith("/components")) return Response.json({ meta: { components: [] } })
      return Response.json({
        meta: {
          variables,
          variableCollections: {
            palette: {
              defaultModeId: "light",
              modes: [
                { modeId: "light", name: "Light" },
                { modeId: "dark", name: "Dark" }
              ]
            }
          }
        }
      })
    }) as typeof fetch
    try {
      const committed = await buildContract(undefined, { cwd: tempDir, silent: true })
      writeContract(tempDir, committed)
      variables = {
        brand: color("brand", { light: alias("light"), dark: alias("dark") }),
        light: variables.light,
        dark: color("dark", { light: white })
      }
      const result = await verify(undefined, { cwd: tempDir })
      expect(result.status).toBe("stale")
      expect(result.drift.changes).toContain("token alias binding changed: colors.color-brand")
      expect(result.drift.changes).toContain("token value resolution changed: colors.color-brand (dark) (unresolved)")
      expect(result.drift.changes.some((change) => change.startsWith("token mode changed: colors.color-brand"))).toBe(
        false
      )
      expect(result.drift.changes).not.toContain("token alias binding changed: colors.color-brand (dark)")
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("equivalent default and mode spellings do not make a contract stale", async () => {
    fs.writeFileSync(
      path.join(tempDir, "styles.css"),
      `:root { --color-brand: #ffffff; } .dark { --color-brand: #000000; }`
    )
    writeConfig(tempDir)
    const tokens = emptyTokenMap()
    tokens.colors["color-brand"] = {
      name: "color-brand",
      value: "#fff",
      modes: { dark: "#000" },
      source: { adapter: "codebase", file: "styles.css", line: 1 }
    }
    writeContract(tempDir, { tokens })

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("clean")
    expect(result.drift.changes).toEqual([])
  })

  test("--strict escalates stale from exit 1 to exit 2", async () => {
    fs.writeFileSync(path.join(tempDir, "styles.css"), ":root { --color-primary: oklch(0.5 0.2 260); }")
    writeConfig(tempDir)
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir, strict: true })
    expect(result.status).toBe("stale")
    expect(result.exitCode).toBe(2)
  })

  test("unresolved conflicts take priority over staleness", async () => {
    fs.writeFileSync(path.join(tempDir, "a.css"), ":root { --color-primary: #000; }")
    fs.writeFileSync(path.join(tempDir, "b.css"), ":root { --color-primary: #fff; }")
    writeConfig(tempDir)
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir })
    // Even though both conditions hold, we report the conflict as the primary status.
    expect(result.status).toBe("unresolved-conflicts")
    expect(result.exitCode).toBe(1)
  })

  test("accepts an explicit config path", async () => {
    writeConfig(tempDir)
    writeContract(tempDir)
    const explicit = path.join(tempDir, "primitiv.config.js")
    const result = await verify(explicit, { cwd: "/" })
    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
  })
})

describe("verify — comparison diagnostics", () => {
  test("default strict verification reports freshly rebuilt diagnostics and ignores canonical ordering", async () => {
    const originalFetch = globalThis.fetch
    fs.mkdirSync(path.join(tempDir, "admin"))
    fs.mkdirSync(path.join(tempDir, "storefront"))
    fs.writeFileSync(
      path.join(tempDir, "admin/Button.tsx"),
      `export function Button(_props: { size?: "sm" | "lg" }) { return <button /> }`
    )
    fs.writeFileSync(path.join(tempDir, "storefront/Button.tsx"), `export function Button() { return <button /> }`)
    fs.writeFileSync(
      path.join(tempDir, "Button.stories.tsx"),
      `export default { title: "Button", args: { size: "sm" } }
export const Primary = {}`
    )
    fs.writeFileSync(
      path.join(tempDir, "primitiv.config.js"),
      `module.exports = {
  sources: {
    codebase: { root: ".", patterns: ["**/*.tsx"], ignore: ["node_modules/**"] },
    storybook: { url: "https://storybook.example.test", sourceRoot: "." }
  },
  governance: { sourceOfTruth: "codebase", onConflict: "warn" },
  output: { path: "./primitiv.contract.json" }
}`
    )
    globalThis.fetch = (async () =>
      Response.json({
        entries: {
          button: {
            type: "story",
            id: "button--primary",
            title: "Button",
            name: "Primary",
            importPath: "./Button.stories.tsx",
            args: { size: "sm" }
          }
        }
      })) as typeof fetch

    try {
      const committed = await buildContract(undefined, { cwd: tempDir, silent: true })
      expect(committed.comparisonDiagnostics).toMatchObject({
        total: 1,
        byReason: { "ambiguous-identity": 1 }
      })
      const diagnostic = committed.comparisonDiagnostics?.items[0]
      if (!diagnostic) throw new Error("Expected an ambiguous identity diagnostic")
      diagnostic.adapters?.reverse()
      diagnostic.componentIds?.reverse()
      fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify(committed, null, 2))

      const result = await verify(undefined, { cwd: tempDir, strict: true, verbose: true })

      expect(result.status).toBe("clean")
      expect(result.exitCode).toBe(0)
      expect(result.drift.changes).toEqual([])
      expect(result.comparisonDiagnostics.total).toBe(1)
      expect(result.messages).toContain("Could not complete 1 component comparison.")
      expect(result.messages).toContain("  Could not compare: Multiple components matched this identity.")
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("--fast returns saved diagnostics without changing clean status or exit policy", async () => {
    writeConfig(tempDir)
    const diagnostics = comparisonDiagnostics()
    writeContract(tempDir, { comparisonDiagnostics: diagnostics })

    const result = await verify(undefined, { cwd: tempDir, fast: true, strict: true, json: true })

    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
    expect(result.comparisonDiagnostics).toEqual(diagnostics)
    expect(result.conflicts).toEqual({ total: 0, pending: 0 })
    expect(result.messages).toContain("Could not complete 1 component comparison. Run with --verbose for details.")
    expect(result.messages.some((message) => message.includes("Figma’s variant values"))).toBe(false)
  })

  test("--verbose renders field-specific reasons and bounded truncation context", async () => {
    writeConfig(tempDir)
    writeContract(tempDir, {
      comparisonDiagnostics: comparisonDiagnostics({
        total: 124,
        truncated: true,
        byReason: { "unsupported-type-vocabulary": 124 },
        items: [
          {
            type: "could-not-compare",
            reason: "unsupported-type-vocabulary",
            name: "Button",
            adapters: ["figma"],
            componentIds: ["figma:Button"],
            fieldPath: ["props", "size", "values"]
          }
        ]
      })
    })

    const result = await verify(undefined, { cwd: tempDir, fast: true, verbose: true })
    const rendered = result.messages.join("\n")

    expect(rendered).toContain("Could not complete 124 component comparisons")
    expect(rendered).toContain("props.size.values")
    expect(rendered).toContain("The source’s prop type could not be mapped to a supported comparison type.")
    expect(rendered).toContain("Showing 1 of 124 comparison diagnostics.")
  })

  test("legacy contracts expose an empty diagnostic result in --fast mode", async () => {
    writeConfig(tempDir)
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir, fast: true })

    expect(result.comparisonDiagnostics).toEqual({ total: 0, truncated: false, byReason: {}, items: [] })
    expect(result.messages.some((message) => message.includes("Could not complete"))).toBe(false)
  })

  test("treats an explicit empty collection as equivalent to an omitted fresh collection", async () => {
    writeConfig(tempDir)
    writeContract(tempDir, {
      comparisonDiagnostics: { total: 0, truncated: false, byReason: {}, items: [] }
    })

    const result = await verify(undefined, { cwd: tempDir })

    expect(result.status).toBe("clean")
    expect(result.drift.changes).toEqual([])
    expect(result.comparisonDiagnostics).toEqual({ total: 0, truncated: false, byReason: {}, items: [] })
  })

  test("--verbose explains every supported reason, including identity diagnostics without a field", async () => {
    writeConfig(tempDir)
    writeContract(tempDir, {
      comparisonDiagnostics: {
        total: 5,
        truncated: false,
        byReason: {
          "ambiguous-identity": 1,
          "within-adapter-disagreement": 1,
          "incomplete-formal-evidence": 1,
          "unsupported-type-vocabulary": 1,
          "participant-bound-exceeded": 1
        },
        items: [
          { type: "could-not-compare", reason: "ambiguous-identity", name: "Button" },
          { type: "could-not-compare", reason: "within-adapter-disagreement", name: "Button" },
          { type: "could-not-compare", reason: "incomplete-formal-evidence", name: "Button" },
          { type: "could-not-compare", reason: "unsupported-type-vocabulary", name: "Button" },
          { type: "could-not-compare", reason: "participant-bound-exceeded", name: "Button" }
        ]
      }
    })

    const rendered = (await verify(undefined, { cwd: tempDir, fast: true, verbose: true })).messages.join("\n")

    expect(rendered).toContain("Multiple components matched this identity.")
    expect(rendered).toContain("The same source provided conflicting values.")
    expect(rendered).toContain("The declared prop information is incomplete.")
    expect(rendered).toContain("The source’s prop type could not be mapped to a supported comparison type.")
    expect(rendered).toContain("The comparison includes more components than the supported limit.")
    expect(rendered).not.toContain("Run with --verbose")
  })

  test("default verification uses fresh diagnostics and treats a changed collection as contract drift", async () => {
    writeConfig(tempDir)
    writeContract(tempDir, { comparisonDiagnostics: comparisonDiagnostics() })

    const result = await verify(undefined, { cwd: tempDir })

    expect(result.status).toBe("stale")
    expect(result.exitCode).toBe(1)
    expect(result.comparisonDiagnostics).toEqual({ total: 0, truncated: false, byReason: {}, items: [] })
    expect(result.drift.changes).toContain("component comparison diagnostics changed")
    expect(result.messages.some((message) => message.includes("Could not complete"))).toBe(false)
  })

  test.each([false, true])("rejects inconsistent diagnostic counters before %s-mode rendering", async (fast) => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    contract.comparisonDiagnostics = {
      total: 2,
      truncated: false,
      byReason: { "ambiguous-identity": 1 },
      items: [{ type: "could-not-compare", reason: "ambiguous-identity", name: "Button" }]
    }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir, fast })

    expect(result.status).toBe("invalid-contract")
    expect(result.exitCode).toBe(3)
    expect(result.messages.join("\n")).toContain("comparisonDiagnostics")
  })
})

describe("verify — hardcoded token values", () => {
  function writeConfigWithJSX(root: string) {
    const body = `module.exports = {
  sources: {
    codebase: { root: ".", patterns: ["**/*.tsx", "**/*.css"], ignore: ["node_modules/**"] }
  },
  governance: { sourceOfTruth: "codebase", onConflict: "warn" },
  output: { path: "./primitiv.contract.json" }
}
`
    fs.writeFileSync(path.join(root, "primitiv.config.js"), body)
  }

  test("returns token-misuse-detected (exit 1) when violations exist", async () => {
    writeConfigWithJSX(tempDir)
    fs.writeFileSync(path.join(tempDir, "Button.tsx"), `<button className="bg-[#ff0000]" />`)
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("token-misuse-detected")
    expect(result.exitCode).toBe(1)
    expect(result.violations.total).toBe(1)
    expect(result.violations.reported[0].context).toBe("bg-[#ff0000]")
  })

  test("--strict escalates token-misuse from exit 1 to exit 2", async () => {
    writeConfigWithJSX(tempDir)
    fs.writeFileSync(path.join(tempDir, "Button.tsx"), `<button className="bg-[#ff0000]" />`)
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir, strict: true })
    expect(result.status).toBe("token-misuse-detected")
    expect(result.exitCode).toBe(2)
  })

  test("conflicts take precedence over violations in reported status", async () => {
    writeConfigWithJSX(tempDir)
    fs.writeFileSync(path.join(tempDir, "Button.tsx"), `<button className="bg-[#ff0000]" />`)
    fs.writeFileSync(path.join(tempDir, "a.css"), `:root { --color-primary: #000; }`)
    fs.writeFileSync(path.join(tempDir, "b.css"), `:root { --color-primary: #fff; }`)
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("unresolved-conflicts")
    expect(result.exitCode).toBe(1)
    // Violations are still tracked even when conflicts win the status field.
    expect(result.violations.total).toBe(1)
  })

  test("violation message includes smart-match suggestion to a matching token", async () => {
    writeConfigWithJSX(tempDir)
    fs.writeFileSync(path.join(tempDir, "tokens.css"), ":root { --color-destructive: #ff0000; }")
    fs.writeFileSync(path.join(tempDir, "Button.tsx"), `<button className="bg-[#ff0000]" />`)
    writeContract(tempDir, {
      tokens: {
        colors: {
          "color-destructive": {
            name: "color-destructive",
            value: "#ff0000",
            source: { adapter: "codebase", file: "tokens.css", line: 1 }
          }
        },
        spacing: {},
        typography: {},
        borderRadius: {},
        shadows: {}
      }
    })

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("token-misuse-detected")
    expect(result.violations.reported[0].suggestion?.token).toBe("color-destructive")
    expect(result.messages.some((m) => m.includes("use var(--color-destructive)"))).toBe(true)
  })

  test("// primitiv-ignore-next-line suppresses a violation end-to-end", async () => {
    writeConfigWithJSX(tempDir)
    // Use lowercase filename so the scanner's filename-component fallback
    // (Button.tsx → component "Button") doesn't add unrelated drift here.
    fs.writeFileSync(
      path.join(tempDir, "button.tsx"),
      ["// primitiv-ignore-next-line", `<button className="bg-[#ff0000]" />`].join("\n")
    )
    writeContract(tempDir)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("clean")
    expect(result.violations.total).toBe(0)
  })

  test("legacy contract without violations field doesn't crash (--fast)", async () => {
    writeConfig(tempDir)
    writeContract(tempDir)
    // No violations field on the contract — older Primitiv writes look like this.
    const result = await verify(undefined, { cwd: tempDir, fast: true })
    expect(result.violations.total).toBe(0)
    expect(result.violations.reported).toEqual([])
  })
})

describe("verify --fast (legacy mtime check)", () => {
  test("returns stale when source mtimes are newer than contract.generatedAt", async () => {
    fs.writeFileSync(path.join(tempDir, "styles.css"), ":root { --color-primary: oklch(0.5 0.2 260); }")
    writeConfig(tempDir)
    // Stamp contract one hour in the past so the just-written css is "newer" by mtime.
    const oldDate = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    writeContract(tempDir, { generatedAt: oldDate })

    const result = await verify(undefined, { cwd: tempDir, fast: true })
    expect(result.status).toBe("stale")
    expect(result.exitCode).toBe(1)
    expect(result.drift.isStale).toBe(true)
    expect(result.drift.changes.some((c) => c.includes("source modified") && c.includes("styles.css"))).toBe(true)
  })

  test("returns clean when no source mtimes exceed contract.generatedAt", async () => {
    writeConfig(tempDir)
    writeContract(tempDir)
    const result = await verify(undefined, { cwd: tempDir, fast: true })
    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
  })

  // A dangling symlink is the stable stand-in for the real race: the glob matches the
  // entry, the stat fails. Deleting a file mid-scan produces the same ENOENT.
  test("counts a file that disappeared after the glob as stale instead of crashing", async () => {
    writeConfig(tempDir)
    writeContract(tempDir)
    fs.symlinkSync(path.join(tempDir, "deleted.css"), path.join(tempDir, "ghost.css"))

    const result = await verify(undefined, { cwd: tempDir, fast: true })
    expect(result.status).toBe("stale")
    expect(result.drift.changes.some((c) => c.includes("ghost.css"))).toBe(true)
  })
})

describe("verify — component identity migration (0.2 → 0.3)", () => {
  function writeTsxConfig(root: string) {
    const body = `module.exports = {
  sources: {
    codebase: { root: ".", patterns: ["**/*.tsx"], ignore: ["node_modules/**"] }
  },
  governance: { sourceOfTruth: "codebase", onConflict: "warn" },
  output: { path: "./primitiv.contract.json" }
}
`
    fs.writeFileSync(path.join(root, "primitiv.config.js"), body)
  }

  test("re-key recognizer reports bare-name → path-id as a re-key, not remove+add", async () => {
    fs.mkdirSync(path.join(tempDir, "ui"))
    fs.writeFileSync(path.join(tempDir, "ui/Button.tsx"), `export function Button() { return <button /> }`)
    writeTsxConfig(tempDir)
    // A pre-0.3 committed contract: bare-name key, no displayName, no name index.
    writeContract(tempDir, {
      version: "0.2.0",
      components: { Button: { name: "Button", source: { adapter: "codebase", file: "ui/Button.tsx" } } }
    })

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toContain("component re-keyed: Button → ui/Button")
    expect(result.drift.changes.some((c) => c.startsWith("component removed"))).toBe(false)
    expect(result.drift.changes.some((c) => c.startsWith("component added"))).toBe(false)
  })

  test("same-name coexistence warns but passes — exit stays 0", async () => {
    fs.mkdirSync(path.join(tempDir, "list"))
    fs.mkdirSync(path.join(tempDir, "menu"))
    fs.writeFileSync(path.join(tempDir, "list/Item.tsx"), `export function Item() { return <li /> }`)
    fs.writeFileSync(path.join(tempDir, "menu/Item.tsx"), `export function Item() { return <li /> }`)
    writeTsxConfig(tempDir)
    // Commit a contract that matches a fresh rebuild exactly, so coexistence is the only signal.
    const built = await buildContract(undefined, { cwd: tempDir, silent: true })
    fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify(built, null, 2))

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
    expect(result.messages.some((m) => m.includes("intentional coexistence"))).toBe(true)
  })

  test("reports the Storybook full-title migration as one re-key plus the formerly overwritten addition", async () => {
    const originalFetch = globalThis.fetch
    fs.writeFileSync(
      path.join(tempDir, "primitiv.config.js"),
      `module.exports = {
  sources: { storybook: { url: "https://storybook.example.test" } },
  governance: { sourceOfTruth: "storybook", onConflict: "warn" },
  output: { path: "./primitiv.contract.json" }
}`
    )
    writeContract(tempDir, {
      version: "2.16.0",
      sources: ["storybook"],
      components: {
        "storybook:Button": {
          name: "Button",
          displayName: "Button",
          source: { adapter: "storybook", file: "./AdminButton.stories.tsx" }
        }
      },
      componentNameIndex: { Button: ["storybook:Button"] },
      sourceStatuses: {
        codebase: { status: "skipped" },
        figma: { status: "skipped" },
        storybook: { status: "ok", tokens: 0, components: 1 }
      }
    })
    globalThis.fetch = (async () =>
      Response.json({
        entries: {
          admin: {
            type: "story",
            id: "admin-button--primary",
            title: "Admin/Button",
            name: "Primary",
            importPath: "./AdminButton.stories.tsx"
          },
          storefront: {
            type: "story",
            id: "storefront-button--primary",
            title: "Storefront/Button",
            name: "Primary",
            importPath: "./StorefrontButton.stories.tsx"
          }
        }
      })) as typeof fetch

    try {
      const result = await verify(undefined, { cwd: tempDir })
      expect(result.drift.changes).toContain("component re-keyed: storybook:Button → storybook:Admin/Button")
      expect(result.drift.changes).toContain("component added: storybook:Storefront/Button")
      expect(result.drift.changes.some((change) => change === "component removed: storybook:Button")).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

describe("verify — component relationship drift", () => {
  test("legacy missing API evidence is stale once and clean after rebuilding", async () => {
    writeConfig(tempDir, ["**/*.tsx"])
    fs.writeFileSync(
      path.join(tempDir, "Button.tsx"),
      'export function Button({ size }: { size?: "sm" | "lg" }) { return <button /> }'
    )
    fs.writeFileSync(
      path.join(tempDir, "Screen.tsx"),
      'import { Button } from "./Button"; export function Screen() { return <Button size="sm" /> }'
    )
    const legacy = await buildContract(undefined, { cwd: tempDir, silent: true })
    delete legacy.components.Button.props
    delete legacy.components.Button.usage?.props
    writeContract(tempDir, legacy)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.exitCode).toBe(1)
    expect(result.drift.changes).toEqual([
      "component prop added: Button props.size",
      'component observed value added: Button usage.props.size ("sm")'
    ])
    const strict = await verify(undefined, { cwd: tempDir, strict: true })
    expect(strict.exitCode).toBe(2)

    writeContract(tempDir, await buildContract(undefined, { cwd: tempDir, silent: true }))
    const refreshed = await verify(undefined, { cwd: tempDir })
    expect(refreshed.status).toBe("clean")
    expect(refreshed.drift.changes).toEqual([])
  })

  test.each(["constructor", "__proto__", "toString"])("treats %s as an own component ID during removal", async (id) => {
    writeConfig(tempDir)
    writeContract(tempDir, {
      components: Object.fromEntries([[id, { name: "Old", source: { adapter: "codebase" as const } }]])
    })

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toEqual([`component removed: ${id}`])
    expect(result.exitCode).toBe(1)
  })

  test("compares own relationship keys without inheriting prototype counts or targets", async () => {
    writeConfig(tempDir, ["**/*.tsx"])
    fs.writeFileSync(path.join(tempDir, "Card.tsx"), "export function Card() { return <div /> }")
    const saved = await buildContract(undefined, { cwd: tempDir, silent: true })
    saved.components.Card.uses = Object.fromEntries([
      ["__proto__", 1],
      ["constructor", 2]
    ])
    writeContract(tempDir, saved)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toEqual([
      "component use removed: components.Card.uses.__proto__",
      "component use removed: components.Card.uses.constructor"
    ])
    expect(result.exitCode).toBe(1)
  })

  function writeTsxConfig(root: string) {
    const body = `module.exports = {
  sources: {
    codebase: { root: ".", patterns: ["**/*.tsx"], ignore: ["node_modules/**"] }
  },
  governance: { sourceOfTruth: "codebase", onConflict: "warn" },
  output: { path: "./primitiv.contract.json" }
}
`
    fs.writeFileSync(path.join(root, "primitiv.config.js"), body)
  }

  async function commitCurrentBuild(): Promise<PrimitivContract> {
    const contract = await buildContract(undefined, { cwd: tempDir, silent: true })
    fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify(contract, null, 2))
    return contract
  }

  test("reports added, removed, and count-changed component uses", async () => {
    writeTsxConfig(tempDir)
    fs.writeFileSync(path.join(tempDir, "Child.tsx"), `export function Child() { return <span /> }`)
    fs.writeFileSync(
      path.join(tempDir, "Parent.tsx"),
      `import { Child } from "./Child"; export function Parent() { return <Child /> }`
    )
    await commitCurrentBuild()

    fs.writeFileSync(
      path.join(tempDir, "Parent.tsx"),
      `import { Child } from "./Child"; export function Parent() { return <><Child /><Child /></> }`
    )
    let result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toContain("component use count changed: components.Parent.uses.Child (1 → 2)")
    expect(result.status).toBe("stale")

    fs.writeFileSync(
      path.join(tempDir, "Parent.tsx"),
      `import { Child } from "./Child"; export function Parent() { return <span /> }`
    )
    result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toContain("component use removed: components.Parent.uses.Child")
  })

  test("reports an added edge and usage-only changes independently", async () => {
    writeTsxConfig(tempDir)
    fs.writeFileSync(path.join(tempDir, "Child.tsx"), `export function Child() { return <span /> }`)
    fs.writeFileSync(path.join(tempDir, "Parent.tsx"), `export function Parent() { return <span /> }`)
    await commitCurrentBuild()

    fs.writeFileSync(
      path.join(tempDir, "Parent.tsx"),
      `import { Child } from "./Child"; export function Parent() { return <Child /> }`
    )
    let result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toContain("component use added: components.Parent.uses.Child (1 site)")
    expect(result.drift.changes).toContain("component usage changed: components.Child.usage.sites (0 → 1 sites)")

    await commitCurrentBuild()
    fs.writeFileSync(
      path.join(tempDir, "Page.tsx"),
      `import { Child } from "./Child"; export function Page() { return <Child /> }`
    )
    result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toContain("component usage changed: components.Child.usage.sites (1 → 2 sites)")
    expect(result.drift.changes.some((change) => change.startsWith("component use "))).toBe(false)
  })

  test("treats absent and empty uses as equivalent and keeps fast mode mtime-only", async () => {
    writeTsxConfig(tempDir)
    fs.writeFileSync(path.join(tempDir, "Child.tsx"), `export function Child() { return <span /> }`)
    fs.writeFileSync(path.join(tempDir, "Parent.tsx"), `export function Parent() { return <span /> }`)
    const built = await commitCurrentBuild()
    const committed = JSON.parse(JSON.stringify(built)) as PrimitivContract
    const parent = committed.components.Parent
    if (parent) parent.uses = {}
    fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify(committed, null, 2))

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("clean")
    expect(result.drift.changes).toEqual([])

    if (parent) parent.uses = { Child: 99 }
    fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify(committed, null, 2))
    const fast = await verify(undefined, { cwd: tempDir, fast: true })
    expect(fast.drift.changes).toEqual([])
  })

  test("does not report relationship drift when both owner and target are re-keyed", async () => {
    fs.mkdirSync(path.join(tempDir, "ui"))
    writeTsxConfig(tempDir)
    fs.writeFileSync(path.join(tempDir, "ui/Child.tsx"), `export function Child() { return <span /> }`)
    fs.writeFileSync(
      path.join(tempDir, "ui/Parent.tsx"),
      `import { Child } from "./Child"; export function Parent() { return <Child /> }`
    )
    const fresh = await buildContract(undefined, { cwd: tempDir, silent: true })
    const committed = JSON.parse(JSON.stringify(fresh)) as PrimitivContract
    const oldComponents: PrimitivContract["components"] = {
      Parent: { ...committed.components["ui/Parent"], uses: { Child: 1 } },
      Child: { ...committed.components["ui/Child"] }
    }
    committed.components = oldComponents
    fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify(committed, null, 2))

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.drift.changes).toContain("component re-keyed: Parent → ui/Parent")
    expect(result.drift.changes).toContain("component re-keyed: Child → ui/Child")
    expect(result.drift.changes.some((change) => change.startsWith("component use "))).toBe(false)
    expect(result.drift.changes.some((change) => change.startsWith("component usage "))).toBe(false)
  })
})

describe("verify — failed sources", () => {
  function writeStorybookConfig(root: string) {
    const body = `module.exports = {
  sources: {
    codebase: { root: ".", patterns: ["**/*.css"], ignore: ["node_modules/**"] },
    storybook: { url: "http://127.0.0.1:9" }
  },
  governance: { sourceOfTruth: "codebase", onConflict: "warn" },
  output: { path: "./primitiv.contract.json" }
}
`
    fs.writeFileSync(path.join(root, "primitiv.config.js"), body)
  }

  function writeFigmaConfig(root: string) {
    fs.writeFileSync(
      path.join(root, "primitiv.config.js"),
      `module.exports = {
  sources: {
    codebase: { root: ".", patterns: ["**/*.css"], ignore: ["node_modules/**"] },
    figma: { token: "test-token", fileId: "demo-file" }
  },
  governance: { sourceOfTruth: "codebase", onConflict: "warn" },
  output: { path: "./primitiv.contract.json" }
}`
    )
  }

  // A committed contract holding a storybook-sourced component, as a build with a
  // healthy Storybook would have written it.
  function storybookCommit(root: string) {
    writeContract(root, {
      components: {
        "storybook:Button": {
          name: "Button",
          displayName: "Button",
          source: { adapter: "storybook", file: "./Button.stories.tsx" },
          uses: { "storybook:Icon": 2 },
          usage: { sites: 3 }
        }
      },
      componentNameIndex: { Button: ["storybook:Button"] },
      sourceStatuses: {
        codebase: { status: "ok", tokens: 0, components: 0 },
        figma: { status: "skipped" },
        storybook: { status: "ok", tokens: 0, components: 1 }
      }
    })
  }

  test("entries from a source that failed during rebuild are not reported as removed", async () => {
    writeStorybookConfig(tempDir)
    storybookCommit(tempDir)

    const result = await verify(undefined, { cwd: tempDir })
    // The unreachable Storybook must read as "unknown", not "Button was removed".
    expect(result.drift.changes.some((c) => c.includes("storybook:Button"))).toBe(false)
    expect(result.drift.isStale).toBe(false)
    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
    expect(result.failedSources).toEqual([{ name: "storybook", error: expect.stringContaining("Storybook") }])
    expect(result.messages.some((m) => m.includes("failed to scan"))).toBe(true)
  })

  test("--strict escalates a failed source to exit 2 (source-scan-failed)", async () => {
    writeStorybookConfig(tempDir)
    storybookCommit(tempDir)

    const result = await verify(undefined, { cwd: tempDir, strict: true })
    expect(result.status).toBe("source-scan-failed")
    expect(result.exitCode).toBe(2)
  })

  test("a failed Figma source does not report its previously sourced mode as removed", async () => {
    const originalFetch = globalThis.fetch
    try {
      fs.writeFileSync(path.join(tempDir, "tokens.css"), ":root { --color-brand: #fff; }")
      writeFigmaConfig(tempDir)
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : input.toString()
        if (url.endsWith("/variables/local")) {
          return Response.json({
            meta: {
              variables: {
                brand: {
                  id: "brand",
                  name: "color/brand",
                  resolvedType: "COLOR",
                  variableCollectionId: "collection",
                  valuesByMode: { light: { r: 1, g: 1, b: 1, a: 1 }, dark: { r: 0, g: 0, b: 0, a: 1 } }
                }
              },
              variableCollections: {
                collection: {
                  defaultModeId: "light",
                  modes: [
                    { modeId: "light", name: "Light" },
                    { modeId: "dark", name: "Dark" }
                  ]
                }
              }
            }
          })
        }
        if (url.endsWith("/component_sets")) return Response.json({ meta: { component_sets: [] } })
        return Response.json({ meta: { components: [] } })
      }) as typeof fetch
      const committed = await buildContract(undefined, { cwd: tempDir, silent: true })
      expect(committed.tokens.colors["color-brand"]?.modeSources?.dark?.adapter).toBe("figma")
      const token = committed.tokens.colors["color-brand"]
      token.source = { adapter: "figma", metadata: { variableAlias: { id: "VariableID:missing" } } }
      token.value = null
      fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify(committed, null, 2))

      globalThis.fetch = (async () => {
        throw new Error("offline")
      }) as typeof fetch
      const result = await verify(undefined, { cwd: tempDir })
      expect(result.drift.changes).toEqual([])
      expect(result.status).toBe("clean")
      expect(result.failedSources).toEqual([
        { name: "figma", error: "Figma API request failed. Check your network connection and try again." }
      ])
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("--fast surfaces failed sources recorded on the committed contract", async () => {
    writeConfig(tempDir)
    writeContract(tempDir, {
      sourceStatuses: {
        codebase: { status: "ok", tokens: 0, components: 0 },
        figma: { status: "failed", error: "Figma API error (403): Forbidden" },
        storybook: { status: "skipped" }
      }
    })

    const result = await verify(undefined, { cwd: tempDir, fast: true })
    expect(result.failedSources).toEqual([{ name: "figma", error: "Figma API error (403): Forbidden" }])
    expect(result.exitCode).toBe(0)

    const strict = await verify(undefined, { cwd: tempDir, fast: true, strict: true })
    expect(strict.status).toBe("source-scan-failed")
    expect(strict.exitCode).toBe(2)
  })
})

describe("verify — invalid contract", () => {
  test("returns invalid-contract (exit 3) when the contract isn't valid JSON", async () => {
    writeConfig(tempDir)
    fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), "{ not json")
    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("invalid-contract")
    expect(result.exitCode).toBe(3)
    expect(result.messages.join("\n")).toContain("primitiv build")
  })

  test("returns invalid-contract when the contract is valid JSON but missing required fields", async () => {
    writeConfig(tempDir)
    // No conflicts/tokens/components — verify would crash dereferencing `.conflicts.filter()`.
    fs.writeFileSync(path.join(tempDir, "primitiv.contract.json"), JSON.stringify({ version: "1.0.0" }))
    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("invalid-contract")
    expect(result.exitCode).toBe(3)
  })

  test("shared malformed leaves refuse in default and --fast without throwing", async () => {
    writeConfig(tempDir)
    const sharedCases: Array<{
      name: string
      path: string
      mutate: (contract: Record<string, unknown>) => void
    }> = [
      {
        name: "timestamp",
        path: "generatedAt",
        mutate: (contract) => (contract.generatedAt = "not-a-timestamp")
      },
      {
        name: "conflict entry",
        path: "conflicts.0",
        mutate: (contract) => (contract.conflicts = [null])
      },
      {
        name: "pending conflict identity",
        path: "conflicts.0.type",
        mutate: (contract) => (contract.conflicts = [{ resolution: "pending", name: "colors.primary" }])
      },
      {
        name: "pending conflict remediation",
        path: "conflicts.0.suggestedFix",
        mutate: (contract) =>
          (contract.conflicts = [
            { resolution: "pending", type: "token", name: "colors.primary", suggestedFix: ["rebuild"] }
          ])
      },
      {
        name: "pending conflict field path",
        path: "conflicts.0.fieldPath",
        mutate: (contract) =>
          (contract.conflicts = [
            { resolution: "pending", type: "component", name: "Button", fieldPath: ["props", 42] }
          ])
      },
      {
        name: "component name index",
        path: "componentNameIndex.Button",
        mutate: (contract) => (contract.componentNameIndex = { Button: "components/Button" })
      }
    ]

    for (const testCase of sharedCases) {
      for (const fast of [false, true]) {
        const contract = rawContract(tempDir)
        testCase.mutate(contract)
        writeRawContract(tempDir, contract)

        const result = await verify(undefined, { cwd: tempDir, fast, strict: true, json: true })

        expect(result.status, `${testCase.name} (${fast ? "fast" : "default"})`).toBe("invalid-contract")
        expect(result.exitCode).toBe(3)
        expect(result.messages.join("\n")).toContain(testCase.path)
        expect(result.messages.join("\n")).toContain("primitiv build")
      }
    }
  })

  test("default verification refuses malformed structural-comparison leaves", async () => {
    writeConfig(tempDir)
    const defaultCases: Array<{
      path: string
      mutate: (contract: Record<string, unknown>) => void
    }> = [
      {
        path: "tokens.custom",
        mutate: (contract) => (contract.tokens = { custom: null })
      },
      {
        path: "tokens.custom.brand",
        mutate: (contract) => (contract.tokens = { custom: { brand: null } })
      },
      {
        path: "tokens.custom.brand.value",
        mutate: (contract) => (contract.tokens = { custom: { brand: { value: 42, source: { adapter: "codebase" } } } })
      },
      {
        path: "tokens.custom.brand.modes",
        mutate: (contract) =>
          (contract.tokens = {
            custom: { brand: { value: "#fff", source: { adapter: "codebase" }, modes: "dark" } }
          })
      },
      {
        path: "tokens.custom.brand.source",
        mutate: (contract) => (contract.tokens = { custom: { brand: { value: "#fff", source: "codebase" } } })
      },
      {
        path: "components.Button.source",
        mutate: (contract) => (contract.components = { Button: { name: "Button", source: null } })
      },
      {
        path: "components.Button.props.size.required",
        mutate: (contract) =>
          (contract.components = {
            Button: { name: "Button", source: { adapter: "codebase" }, props: { size: { required: "yes" } } }
          })
      },
      {
        path: "components.Button.usage.props.size.0",
        mutate: (contract) =>
          (contract.components = {
            Button: {
              name: "Button",
              source: { adapter: "codebase" },
              usage: { sites: 1, props: { size: [{}] } }
            }
          })
      },
      {
        path: "components.Button.demonstrated.extraction",
        mutate: (contract) =>
          (contract.components = {
            Button: {
              name: "Button",
              source: { adapter: "storybook" },
              demonstrated: { title: "Button", extraction: "partial", storyCount: 0 }
            }
          })
      },
      {
        path: "components.Button.demonstrated.incomplete",
        mutate: (contract) =>
          (contract.components = {
            Button: {
              name: "Button",
              source: { adapter: "storybook" },
              demonstrated: { title: "Button", extraction: "source", storyCount: 0, incomplete: "yes" }
            }
          })
      }
    ]

    for (const testCase of defaultCases) {
      const contract = rawContract(tempDir)
      testCase.mutate(contract)
      writeRawContract(tempDir, contract)

      const result = await verify(undefined, { cwd: tempDir })

      expect(result.status).toBe("invalid-contract")
      expect(result.exitCode).toBe(3)
      expect(result.messages.join("\n")).toContain(testCase.path)
    }
  })

  test("default verification validates opaque own __proto__ prop names", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    const props: Record<string, unknown> = {}
    Object.defineProperty(props, "__proto__", { enumerable: true, value: { required: "yes" } })
    contract.components = { Button: { name: "Button", source: { adapter: "codebase" }, props } }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("invalid-contract")
    expect(result.messages.join("\n")).toContain("__proto__")
  })

  test("rejects excessively nested demonstrated values without a recursion error", async () => {
    writeConfig(tempDir)
    let value: unknown = "leaf"
    for (let depth = 0; depth < 70; depth++) value = [value]
    const contract = rawContract(tempDir)
    contract.components = {
      Button: {
        name: "Button",
        source: { adapter: "storybook" },
        demonstrated: { title: "Button", extraction: "source", storyCount: 0, defaultArgs: { config: value } }
      }
    }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("invalid-contract")
    expect(result.exitCode).toBe(3)
    expect(result.messages.join("\n")).toContain("nested levels")
  })

  test("default verification validates an own __proto__ component entry", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    const components: Record<string, unknown> = {}
    Object.defineProperty(components, "__proto__", { enumerable: true, value: null })
    contract.components = components
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("invalid-contract")
    expect(result.messages.join("\n")).toContain("components.__proto__")
  })

  test("default verification accepts valid static relationship counts", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    contract.components = {
      "ui/Button": {
        name: "Button",
        source: { adapter: "codebase", file: "ui/Button.tsx" },
        uses: { "ui/Icon": 2 },
        usage: { sites: 1 }
      }
    }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })

    expect(result.status).not.toBe("invalid-contract")
    expect(result.exitCode).not.toBe(3)
  })

  test("default verification accepts legacy components without relationship facts", async () => {
    fs.mkdirSync(path.join(tempDir, "ui"))
    fs.writeFileSync(path.join(tempDir, "ui/Button.tsx"), `export function Button() { return <button /> }`)
    writeConfig(tempDir, ["**/*.tsx"])
    const contract = await buildContract(undefined, { cwd: tempDir, silent: true })
    expect(contract.components["ui/Button"]?.uses).toBeUndefined()
    expect(contract.components["ui/Button"]?.usage).toBeUndefined()
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })

    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
    expect(result.drift.isStale).toBe(false)
    expect(result.drift.changes).toEqual([])
  })

  test("default verification accepts an empty uses map for compatibility", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    contract.components = {
      "ui/Button": {
        name: "Button",
        source: { adapter: "codebase", file: "ui/Button.tsx" },
        uses: {}
      }
    }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })

    expect(result.status).not.toBe("invalid-contract")
    expect(result.exitCode).not.toBe(3)
  })

  test("default verification refuses malformed static relationship counts", async () => {
    writeConfig(tempDir)
    const invalidCounts: Array<{ name: string; value: unknown }> = [
      { name: "zero", value: 0 },
      { name: "negative", value: -1 },
      { name: "fractional", value: 1.5 },
      { name: "numeric string", value: "2" },
      { name: "null", value: null },
      { name: "object", value: {} },
      { name: "array", value: [] }
    ]
    const relationshipLeaves: Array<{
      path: string
      fields: (value: unknown) => Record<string, unknown>
    }> = [
      {
        path: "components.ui/Button.uses.ui/Icon",
        fields: (value) => ({ uses: { "ui/Icon": value } })
      },
      {
        path: "components.ui/Button.usage.sites",
        fields: (value) => ({ usage: { sites: value } })
      }
    ]

    for (const invalidCount of invalidCounts) {
      for (const leaf of relationshipLeaves) {
        const contract = rawContract(tempDir)
        contract.components = {
          "ui/Button": {
            name: "Button",
            source: { adapter: "codebase", file: "ui/Button.tsx" },
            ...leaf.fields(invalidCount.value)
          }
        }
        writeRawContract(tempDir, contract)

        const result = await verify(undefined, { cwd: tempDir })

        expect(result.status, `${leaf.path} (${invalidCount.name})`).toBe("invalid-contract")
        expect(result.exitCode).toBe(3)
        expect(result.messages.join("\n")).toContain(leaf.path)
        expect(result.messages.join("\n")).toContain("primitiv build")
      }
    }
  })

  test("default verification refuses usage without a site count", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    contract.components = {
      "ui/Button": {
        name: "Button",
        source: { adapter: "codebase", file: "ui/Button.tsx" },
        usage: {}
      }
    }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })

    expect(result.status).toBe("invalid-contract")
    expect(result.exitCode).toBe(3)
    expect(result.messages.join("\n")).toContain("components.ui/Button.usage.sites")
  })

  test("--fast does not impose default-only deep token/component validation", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    contract.tokens = { custom: { brand: null } }
    contract.components = { Button: null }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir, fast: true })

    expect(result.status).toBe("clean")
    expect(result.exitCode).toBe(0)
  })

  test("--fast refuses malformed committed scan health and violations", async () => {
    writeConfig(tempDir)
    const fastCases: Array<{
      path: string
      mutate: (contract: Record<string, unknown>) => void
    }> = [
      {
        path: "sourceStatuses.codebase.status",
        mutate: (contract) => (contract.sourceStatuses = { codebase: { status: "partial" } })
      },
      {
        path: "sourceStatuses.codebase.error",
        mutate: (contract) => (contract.sourceStatuses = { codebase: { status: "failed", error: ["down"] } })
      },
      {
        path: "violations.0.context",
        mutate: (contract) =>
          (contract.violations = [
            {
              type: "token-misuse",
              category: "colors",
              found: "#fff",
              context: 42,
              source: { file: "Button.tsx", line: 1, column: 1 }
            }
          ])
      },
      {
        path: "violations.0.suggestion.token",
        mutate: (contract) =>
          (contract.violations = [
            {
              type: "token-misuse",
              category: "colors",
              found: "#fff",
              context: "bg-[#fff]",
              source: { file: "Button.tsx", line: 1, column: 1 },
              suggestion: { token: null, category: "colors", value: "#fff" }
            }
          ])
      }
    ]

    for (const testCase of fastCases) {
      const contract = rawContract(tempDir)
      testCase.mutate(contract)
      writeRawContract(tempDir, contract)

      const result = await verify(undefined, { cwd: tempDir, fast: true })

      expect(result.status).toBe("invalid-contract")
      expect(result.exitCode).toBe(3)
      expect(result.messages.join("\n")).toContain(testCase.path)
    }
  })

  test("default verification validates saved source health now used for comparison eligibility", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    contract.sourceStatuses = { codebase: { status: "partial" } }
    contract.violations = [{ context: 42 }]
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })

    expect(result.status).toBe("invalid-contract")
    expect(result.exitCode).toBe(3)
    expect(result.violations.reported).toEqual([])
  })

  test("default verification keeps token provenance optional but validates it when present", async () => {
    writeConfig(tempDir)
    const withoutSource = rawContract(tempDir)
    withoutSource.tokens = { custom: { brand: { value: "#fff" } } }
    writeRawContract(tempDir, withoutSource)
    expect((await verify(undefined, { cwd: tempDir })).status).not.toBe("invalid-contract")

    const malformedSource = rawContract(tempDir)
    malformedSource.tokens = { custom: { brand: { value: "#fff", source: { adapter: "future" } } } }
    writeRawContract(tempDir, malformedSource)
    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("invalid-contract")
    expect(result.messages.join("\n")).toContain("tokens.custom.brand.source.adapter")
  })

  test("default verification validates bounded alias evidence on defaults and modes", async () => {
    writeConfig(tempDir)
    const oversized = { adapter: "figma", metadata: { variableAlias: { id: "🟦".repeat(300) } } }
    const malformed = { adapter: "figma", metadata: { variableAlias: { id: "valid", key: [] } } }
    const contract = rawContract(tempDir)
    contract.tokens = {
      colors: { brand: { value: "#fff", source: oversized, modes: { dark: "#000" }, modeSources: { dark: malformed } } }
    }
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir })
    expect(result.status).toBe("invalid-contract")
    expect(result.messages.join("\n")).toContain("tokens.colors.brand.source.metadata.variableAlias")
    expect(result.messages.join("\n")).toContain("tokens.colors.brand.modeSources.dark.metadata.variableAlias")
  })

  test("non-pending conflict identity fields stay opaque because verify never renders them", async () => {
    writeConfig(tempDir)
    const contract = rawContract(tempDir)
    contract.conflicts = [{ resolution: "manual", type: 42, name: null, suggestedFix: ["unused"] }]
    writeRawContract(tempDir, contract)

    const result = await verify(undefined, { cwd: tempDir, fast: true })

    expect(result.status).toBe("clean")
    expect(result.conflicts).toEqual({ total: 1, pending: 0 })
  })
})
