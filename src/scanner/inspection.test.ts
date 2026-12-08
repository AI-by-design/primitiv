import { expect, test } from "bun:test"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { buildContract, primitivContractSchema } from "../index"

test("publishes scoped Markdown guides and repo-relative component and token definitions", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "primitiv-guides-"))
  try {
    writeConfig(root, ["ui/*.{tsx,css}", "docs/*.md"], ["ui/Hidden.mdx"])
    write(root, "packages/library/ui/Button.tsx", component("Button"))
    write(root, "packages/library/ui/Button.mdx", "# Button usage\n\nUse the primary variant to submit.")
    write(root, "packages/library/ui/Hidden.mdx", "# Ignored guide")
    write(root, "packages/library/ui/Card.tsx", `${component("Card")}\n${component("CardHeader")}`)
    write(root, "packages/library/ui/Card.md", "# Ambiguous companion\n\n[Definition](./Card.tsx)")
    write(
      root,
      "packages/library/ui/tokens.css",
      ":root { --color-surface: #ffffff; }\n.dark { --color-surface: #111111; }"
    )
    write(root, "packages/library/docs/Using Buttons.md", "# Using Buttons\n\n[Definition](../ui/Button.tsx#L1)")
    write(
      root,
      "packages/library/docs/Examples.md",
      [
        "# Example code",
        "```md",
        "[Fenced](../ui/Button.tsx)",
        "```",
        "<!-- [Comment](../ui/Button.tsx) -->",
        "`[Inline](../ui/Button.tsx)`",
        "[Outside scope](../legacy/Button.tsx)"
      ].join("\n")
    )
    write(root, "packages/library/legacy/Button.tsx", component("Button"))
    write(root, "packages/library/legacy/Button.mdx", "# Legacy usage")
    write(root, "apps/site/Button.mdx", "# Outside source root")
    const contract = await buildContract("primitiv.config.json", { cwd: root, configMode: "data-only", silent: true })
    expect(contract.codebaseInspection).toEqual({
      root: "packages/library",
      patterns: ["ui/*.{tsx,css}", "docs/*.md"],
      ignore: ["ui/Hidden.mdx"],
      files: ["packages/library/ui/Button.tsx", "packages/library/ui/Card.tsx", "packages/library/ui/tokens.css"],
      filesTruncated: false,
      guides: {
        status: "ok",
        items: [
          { title: "Example code", path: "packages/library/docs/Examples.md", components: [] },
          {
            title: "Using Buttons",
            path: "packages/library/docs/Using Buttons.md",
            components: [{ componentId: "ui/Button", evidence: "file-link" }]
          },
          {
            title: "Button usage",
            path: "packages/library/ui/Button.mdx",
            components: [{ componentId: "ui/Button", evidence: "companion" }]
          },
          { title: "Ambiguous companion", path: "packages/library/ui/Card.md", components: [] }
        ]
      }
    })
    expect(contract.components["ui/Button"]?.source).toEqual({
      adapter: "codebase",
      file: "ui/Button.tsx",
      line: 1,
      repositoryFile: "packages/library/ui/Button.tsx"
    })
    const surface = contract.tokens.colors["color-surface"]
    expect(surface?.source.repositoryFile).toBe("packages/library/ui/tokens.css")
    expect(surface?.modeSources?.dark?.repositoryFile).toBe("packages/library/ui/tokens.css")
    expect(primitivContractSchema.safeParse(contract).success).toBe(true)
    const { codebaseInspection: _legacyMissingInspection, ...legacy } = contract
    expect(primitivContractSchema.parse(legacy).codebaseInspection).toBeUndefined()
    expect(
      primitivContractSchema.safeParse({
        ...contract,
        codebaseInspection: { ...contract.codebaseInspection, files: ["../outside.ts"] }
      }).success
    ).toBe(false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("distinguishes an inspected guide-free scope from unreadable or oversized Markdown", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "primitiv-guides-bounds-"))
  try {
    writeConfig(root, ["ui/*.tsx"])
    write(root, "packages/library/ui/Button.tsx", component("Button"))
    const build = () => buildContract("primitiv.config.json", { cwd: root, configMode: "data-only", silent: true })
    expect((await build()).codebaseInspection?.guides).toEqual({ status: "ok", items: [] })
    write(root, "packages/library/ui/Button.mdx", `# Too large\n${"x".repeat(128 * 1024)}`)
    write(root, "not-in-scope.md", "# Symlink target")
    fs.symlinkSync(path.join(root, "not-in-scope.md"), path.join(root, "packages/library/ui/Linked.md"))
    const partial = await build()
    expect(partial.sourceStatuses?.codebase?.status).toBe("ok")
    expect(partial.codebaseInspection?.guides).toEqual({ status: "partial", items: [] })
    expect(partial.components["ui/Button"]?.source.repositoryFile).toBe("packages/library/ui/Button.tsx")
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

function component(name: string): string {
  return `export function ${name}({children}: {children: string}) { return <button>{children}</button> }`
}

function write(root: string, filename: string, contents: string): void {
  const destination = path.join(root, filename)
  fs.mkdirSync(path.dirname(destination), { recursive: true })
  fs.writeFileSync(destination, contents)
}

function writeConfig(root: string, patterns: string[], ignore: string[] = []): void {
  write(
    root,
    "primitiv.config.json",
    JSON.stringify({
      sources: { codebase: { root: "packages/library", patterns, ignore } },
      governance: { sourceOfTruth: "codebase", onConflict: "warn" },
      output: { path: "./primitiv.contract.json" }
    })
  )
}
