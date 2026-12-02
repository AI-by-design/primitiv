import * as fs from "node:fs"
import * as path from "node:path"
import { glob } from "glob"
import { buildContract, loadConfig } from "../index"
import { valuesEquivalent } from "../normalize/value"
import { DEFAULT_GUIDANCE_PATH } from "../rationale/ingestion"
import { safeDisplayText } from "../safe-display"
import { sourceIgnorePatterns } from "../source-files"
import type { Conflict, PrimitivConfig, PrimitivContract, SourceProvenance, Violation } from "../types"
import { primitivContractSchema, summarizeValidationIssues } from "../types"
import { compareComponentApi, formatComponentFieldPath } from "./component-api-drift"
import { verifyDefaultContractSchema, verifyFastContractSchema, verifySharedContractSchema } from "./contract-schema"

export interface VerifyOptions {
  strict?: boolean
  json?: boolean
  verbose?: boolean
  cwd?: string
  // Opt into the legacy mtime-based staleness check. Faster but unreliable
  // anywhere file mtimes get reset (CI, fresh clones). Default verify rebuilds
  // the contract in memory and compares structurally — correct in any
  // environment, slightly slower.
  fast?: boolean
}

export type VerifyStatus =
  | "clean"
  | "stale"
  | "unresolved-conflicts"
  | "token-misuse-detected"
  | "source-scan-failed"
  | "guidance-unverified"
  | "missing-config"
  | "missing-contract"
  | "invalid-contract"
export type VerifyExitCode = 0 | 1 | 2 | 3

export interface VerifyResult {
  status: VerifyStatus
  exitCode: VerifyExitCode
  messages: string[]
  contract: {
    generatedAt?: string
    ageHours?: number
  }
  conflicts: {
    total: number
    pending: number
  }
  comparisonDiagnostics: PrimitivContract["comparisonDiagnostics"]
  drift: {
    isStale: boolean
    // Human-readable change descriptions. Default mode lists structural
    // diffs ("token added: colors.color-warning"); --fast lists modified
    // source files ("source modified: tokens.css").
    changes: string[]
  }
  violations: {
    total: number
    // First N violations included for direct display. Full list is on the
    // contract itself; agents fetch it via the get_violations MCP tool.
    reported: Violation[]
  }
  // Sources that failed to scan — during the rebuild in default mode, or as recorded
  // on the committed contract in --fast mode. Warn-level by default; --strict
  // escalates to a hard failure (exit 2). Drift for a failed source's entries is not
  // evaluated, so an unreachable Figma never reads as "every figma token removed".
  failedSources: Array<{ name: string; error?: string }>
  guidanceHealth?: PrimitivContract["guidanceHealth"]
  guidanceVerified?: boolean
}

const MAX_REPORTED_CHANGES = 10
const MAX_REPORTED_CONFLICTS = 5
const MAX_REPORTED_VIOLATIONS = 5
const MAX_DETECTED_NEWER_FILES = 10

const EMPTY_COMPARISON_DIAGNOSTICS: NonNullable<PrimitivContract["comparisonDiagnostics"]> = {
  total: 0,
  truncated: false,
  byReason: {},
  items: []
}

export async function verify(configPath: string | undefined, options: VerifyOptions = {}): Promise<VerifyResult> {
  const cwd = options.cwd ?? process.cwd()
  const resolvedConfigPath = path.resolve(cwd, configPath ?? "primitiv.config.js")

  if (!fs.existsSync(resolvedConfigPath)) {
    return {
      status: "missing-config",
      exitCode: 3,
      messages: [`No config found at ${resolvedConfigPath}. Run \`primitiv init\` in this project first.`],
      contract: {},
      conflicts: { total: 0, pending: 0 },
      comparisonDiagnostics: EMPTY_COMPARISON_DIAGNOSTICS,
      drift: { isStale: false, changes: [] },
      violations: { total: 0, reported: [] },
      failedSources: []
    }
  }

  const config = loadConfig(configPath, cwd)
  const contractPath = config.output.path

  if (!fs.existsSync(contractPath)) {
    return {
      status: "missing-contract",
      exitCode: 3,
      messages: [`No contract at ${contractPath}. Run \`primitiv build\` to generate one.`],
      contract: {},
      conflicts: { total: 0, pending: 0 },
      comparisonDiagnostics: EMPTY_COMPARISON_DIAGNOSTICS,
      drift: { isStale: false, changes: [] },
      violations: { total: 0, reported: [] },
      failedSources: []
    }
  }

  let parsedContract: unknown
  try {
    parsedContract = JSON.parse(fs.readFileSync(contractPath, "utf-8"))
  } catch {
    return invalidContract(contractPath, "it isn't valid JSON")
  }
  const validatedContract = primitivContractSchema.safeParse(parsedContract)
  if (!validatedContract.success) {
    return invalidContract(contractPath, summarizeValidationIssues(validatedContract.error))
  }
  const sharedContract = verifySharedContractSchema.safeParse(parsedContract)
  if (!sharedContract.success) {
    return invalidContract(contractPath, summarizeValidationIssues(sharedContract.error))
  }
  const modeContract = (options.fast ? verifyFastContractSchema : verifyDefaultContractSchema).safeParse(parsedContract)
  if (!modeContract.success) {
    return invalidContract(contractPath, summarizeValidationIssues(modeContract.error))
  }
  // The public envelope plus shared and selected-mode proofs cover every committed
  // leaf this execution dereferences. Keep the original loose object so unrelated
  // and future artifact fields are not stripped or reconstructed.
  const contract = parsedContract as PrimitivContract
  const generatedAt = new Date(contract.generatedAt)
  const ageHours = (Date.now() - generatedAt.getTime()) / (1000 * 60 * 60)

  // In default (rebuild) mode, the rebuilt contract has fresh violations from
  // the current source tree. In --fast mode we trust the committed contract,
  // accepting that violations may be stale (same tradeoff as drift detection).
  const driftAndLint = options.fast
    ? {
        ...(await detectDriftByMtime(config, resolvedConfigPath, generatedAt, contract.guidanceHealth)),
        violations: contract.violations ?? [],
        failedSources: collectFailedSources(contract.sourceStatuses),
        comparisonDiagnostics: canonicalComparisonDiagnostics(contract.comparisonDiagnostics),
        conflicts: contract.conflicts,
        componentNameIndex: contract.componentNameIndex,
        guidanceHealth: contract.guidanceHealth
      }
    : await detectDriftAndLintByRebuild(contract, configPath, cwd)
  const drift = { isStale: driftAndLint.isStale, changes: driftAndLint.changes }
  const violations = driftAndLint.violations
  const hasViolations = violations.length > 0
  const failedSources = driftAndLint.failedSources
  const hasFailedSources = failedSources.length > 0
  const comparisonDiagnostics = driftAndLint.comparisonDiagnostics
  const findingsConflicts = driftAndLint.conflicts
  const pendingConflicts = findingsConflicts.filter((conflict) => conflict.resolution === "pending")
  const hasUnresolvedConflicts = pendingConflicts.length > 0

  const guidanceHealth = driftAndLint.guidanceHealth
  const guidanceVerified = driftAndLint.guidanceVerified && guidanceEvidenceComplete(guidanceHealth)
  const messages: string[] = []
  if (!guidanceVerified) {
    messages.push(
      `! Guidance freshness could not be established. Run full \`primitiv verify\` after correcting guidance diagnostics.`
    )
    if (guidanceHealth && guidanceHealth.total > 0) {
      messages.push(
        `  ${guidanceHealth.total} guidance diagnostics recorded${guidanceHealth.truncated ? " (retained list is incomplete)" : ""}.`
      )
      if (options.verbose)
        for (const item of guidanceHealth.items)
          messages.push(safeDisplayText(`  - ${item.code}: ${item.message}`, 1024))
    }
  }

  if (comparisonDiagnostics.total > 0) {
    const noun = comparisonDiagnostics.total === 1 ? "comparison" : "comparisons"
    messages.push(
      `Could not complete ${comparisonDiagnostics.total} component ${noun}.${
        options.verbose ? "" : " Run with --verbose for details."
      }`
    )
    if (options.verbose) {
      for (const diagnostic of comparisonDiagnostics.items) {
        messages.push(...formatComparisonDiagnostic(diagnostic))
      }
      if (comparisonDiagnostics.truncated) {
        messages.push(
          `Showing ${comparisonDiagnostics.items.length} of ${comparisonDiagnostics.total} comparison diagnostics.`
        )
      }
    }
  }

  if (hasFailedSources) {
    const severity = options.strict ? "✗" : "!"
    for (const failed of failedSources) {
      const line = `${severity} Source '${safeDisplayText(failed.name)}' failed to scan${
        failed.error ? ` (${safeDisplayText(failed.error)})` : ""
      } — its data may be missing; drift for its entries is not evaluated.`
      messages.push(safeDisplayText(line, 1_024))
    }
    if (!options.strict) {
      messages.push(`  Does not fail verify by default; --strict escalates failed sources to a hard failure.`)
    }
  }

  if (hasUnresolvedConflicts) {
    const conflictIsBlocking = options.strict || config.governance.onConflict === "error"
    const severity = conflictIsBlocking ? "✗" : "!"
    messages.push(
      `${severity} ${pendingConflicts.length} pending conflict${pendingConflicts.length === 1 ? "" : "s"} require resolution:`
    )
    for (const conflict of pendingConflicts.slice(0, MAX_REPORTED_CONFLICTS)) {
      const field = conflict.fieldPath?.length ? formatComponentFieldPath(conflict.fieldPath) : undefined
      const componentIds =
        conflict.type === "component" && conflict.componentIds?.length
          ? ` (${[...conflict.componentIds]
              .sort(compareIds)
              .map((id) => safeDisplayText(id, 128))
              .join(", ")})`
          : ""
      messages.push(
        safeDisplayText(
          `  - ${conflict.type}: ${safeDisplayText(conflict.name)}${componentIds}${field ? ` [${field}]` : ""}`,
          1_024
        )
      )
      if (conflict.suggestedFix) messages.push(safeDisplayText(`    → ${conflict.suggestedFix}`, 1_024))
    }
    if (pendingConflicts.length > MAX_REPORTED_CONFLICTS) {
      messages.push(
        `  ... and ${pendingConflicts.length - MAX_REPORTED_CONFLICTS} more.${
          options.fast
            ? " Call get_conflicts via the MCP server for the full saved list."
            : " Rebuild to save the fresh list for MCP."
        }`
      )
    }
    if (!conflictIsBlocking) {
      messages.push(
        `  Does not fail verify by default; governance.onConflict is "${config.governance.onConflict}". --strict escalates pending conflicts to a hard failure.`
      )
    }
  }

  if (hasViolations) {
    const severity = options.strict || !hasUnresolvedConflicts ? "✗" : "!"
    const noun = violations.length === 1 ? "value" : "values"
    messages.push(`${severity} ${violations.length} hardcoded token ${noun} detected:`)
    for (const v of violations.slice(0, MAX_REPORTED_VIOLATIONS)) {
      // Token names are stored bare (`color-destructive`), so the reference is assembled
      // here. `use --color-destructive` reads as a CLI flag rather than a custom property;
      // leading dashes are stripped first so a `--`-prefixed name can't yield `var(----x)`.
      const suggestion = v.suggestion
        ? ` → use var(--${safeDisplayText(v.suggestion.token.replace(/^-+/, ""), 128)})`
        : ` → no matching token`
      messages.push(
        safeDisplayText(
          `  - ${safeDisplayText(v.source.file)}:${v.source.line}  ${safeDisplayText(v.context, 512)}${suggestion}`,
          1_024
        )
      )
    }
    if (violations.length > MAX_REPORTED_VIOLATIONS) {
      messages.push(
        `  ... and ${violations.length - MAX_REPORTED_VIOLATIONS} more.${
          options.fast
            ? " Call get_violations via the MCP server for the full saved list."
            : " Rebuild to save the fresh list for MCP."
        }`
      )
    }
  }

  if (drift.isStale) {
    const severity = options.strict || (!hasUnresolvedConflicts && !hasViolations) ? "✗" : "!"
    const noun = drift.changes.length === 1 ? "change" : "changes"
    messages.push(`${severity} Contract is stale: ${drift.changes.length} ${noun} detected since contract was built.`)
    for (const change of drift.changes.slice(0, MAX_REPORTED_CHANGES)) {
      messages.push(safeDisplayText(`  - ${change}`, 1_024))
    }
    if (drift.changes.length > MAX_REPORTED_CHANGES) {
      messages.push(`  ... and ${drift.changes.length - MAX_REPORTED_CHANGES} more.`)
    }
    messages.push(`  Run \`primitiv build\` to refresh.`)
  }

  if (
    !drift.isStale &&
    !hasUnresolvedConflicts &&
    !hasViolations &&
    !hasFailedSources &&
    comparisonDiagnostics.total === 0 &&
    guidanceVerified
  ) {
    messages.push(`✓ Contract is fresh (age ${formatAge(ageHours)}), no pending conflicts, no hardcoded token values.`)
  }

  // Same-name coexistence is intentional (path-qualified identity) — warn-but-pass, never
  // an exit-code change. Conflict governance is evaluated separately above.
  const coexisting = Object.values(driftAndLint.componentNameIndex ?? {}).filter((ids) => ids.length > 1).length
  if (coexisting > 0) {
    messages.push(
      `! ${coexisting} component name${coexisting === 1 ? "" : "s"} with multiple implementations — intentional coexistence, resolved at lookup by scope/rationale. Does not fail CI.`
    )
  }

  const { status, exitCode } = decideStatus({
    isStale: drift.isStale,
    hasUnresolvedConflicts,
    conflictPolicy: config.governance.onConflict,
    hasViolations,
    hasFailedSources,
    guidanceVerified,
    strict: options.strict === true
  })

  return {
    status,
    exitCode,
    messages,
    contract: {
      generatedAt: contract.generatedAt,
      ageHours: Number(ageHours.toFixed(2))
    },
    conflicts: {
      total: findingsConflicts.length,
      pending: pendingConflicts.length
    },
    comparisonDiagnostics,
    drift,
    violations: {
      total: violations.length,
      reported: violations.slice(0, MAX_REPORTED_VIOLATIONS)
    },
    failedSources,
    guidanceHealth,
    guidanceVerified
  }
}

// A contract file that exists but can't be trusted — invalid JSON, or missing the
// structure verify dereferences. Exit 3, the same file-level class as a missing
// config/contract, with the reason and the fix.
function invalidContract(contractPath: string, reason: string): VerifyResult {
  return {
    status: "invalid-contract",
    exitCode: 3,
    messages: [`Contract at ${contractPath} is malformed (${reason}). Run \`primitiv build\` to regenerate it.`],
    contract: {},
    conflicts: { total: 0, pending: 0 },
    comparisonDiagnostics: EMPTY_COMPARISON_DIAGNOSTICS,
    drift: { isStale: false, changes: [] },
    violations: { total: 0, reported: [] },
    failedSources: []
  }
}

// Default drift + lint pass: rebuild the contract in memory using the existing
// build pipeline (which now includes the lint pass), compare structurally
// against the committed contract, and surface fresh violations from the rebuild.
// Works in any environment because it doesn't depend on file mtimes.
async function detectDriftAndLintByRebuild(
  committed: PrimitivContract,
  configPath: string | undefined,
  cwd: string
): Promise<{
  isStale: boolean
  changes: string[]
  violations: Violation[]
  failedSources: Array<{ name: string; error?: string }>
  comparisonDiagnostics: NonNullable<PrimitivContract["comparisonDiagnostics"]>
  conflicts: Conflict[]
  componentNameIndex: PrimitivContract["componentNameIndex"]
  guidanceHealth: PrimitivContract["guidanceHealth"]
  guidanceVerified: boolean
}> {
  const fresh = await buildContract(configPath, { silent: true, cwd })
  const failedSources = collectFailedSources(fresh.sourceStatuses)
  const incomparableSources = new Set([
    ...collectFailedSources(committed.sourceStatuses).map((source) => source.name),
    ...failedSources.map((source) => source.name)
  ])
  const changes = diffContracts(committed, fresh, incomparableSources)
  return {
    isStale: changes.length > 0,
    changes,
    violations: fresh.violations ?? [],
    failedSources,
    comparisonDiagnostics: canonicalComparisonDiagnostics(fresh.comparisonDiagnostics),
    conflicts: fresh.conflicts,
    componentNameIndex: fresh.componentNameIndex,
    guidanceHealth: fresh.guidanceHealth,
    guidanceVerified: true
  }
}

function collectFailedSources(
  sourceStatuses: PrimitivContract["sourceStatuses"]
): Array<{ name: string; error?: string }> {
  return Object.entries(sourceStatuses ?? {})
    .filter(([, s]) => s.status === "failed")
    .map(([name, s]) => ({ name, ...(s.error ? { error: s.error } : {}) }))
}

// Compare two contracts and return a list of human-readable change descriptions.
// Only the substantive parts of the contract are compared:
//   - token additions / removals / value changes
//   - component additions / removals
//   - declared, observed, and demonstrated component API evidence
//   - component relationship / usage changes
// generatedAt timestamps and source provenance metadata are intentionally
// ignored — drift is about the design surface, not when the file was written.
// Entries whose provenance points at a source that failed during the fresh scan
// are excluded from removal reporting: an unreachable Figma means "unknown",
// not "every figma token was removed".
function diffContracts(committed: PrimitivContract, fresh: PrimitivContract, failedSources?: Set<string>): string[] {
  const changes: string[] = []
  const failed = failedSources ?? new Set<string>()

  const allCategories = new Set([...Object.keys(committed.tokens), ...Object.keys(fresh.tokens)])
  for (const category of allCategories) {
    type DiffToken = {
      value: string | null
      source?: Partial<SourceProvenance>
      modes?: Record<string, string | null>
      modeSources?: Record<string, Partial<SourceProvenance>>
      rationale?: unknown
    }
    const committedTokens = (committed.tokens as Record<string, Record<string, DiffToken>>)[category] || {}
    const freshTokens = (fresh.tokens as Record<string, Record<string, DiffToken>>)[category] || {}
    const allNames = new Set([...Object.keys(committedTokens), ...Object.keys(freshTokens)])
    for (const name of allNames) {
      const c = committedTokens[name]
      const f = freshTokens[name]
      if (!c) {
        changes.push(`token added: ${category}.${name}`)
      } else if (!f) {
        if (!failed.has(c.source?.adapter ?? "")) changes.push(`token removed: ${category}.${name}`)
      } else {
        if (!failed.has(c.source?.adapter ?? "") && !failed.has(f.source?.adapter ?? "")) {
          changes.push(
            ...compareTokenSlot({
              category,
              name,
              committed: { value: c.value, source: c.source },
              fresh: { value: f.value, source: f.source }
            })
          )
        }
        if (!guidanceEquivalent(c.rationale, f.rationale)) changes.push(`token rationale changed: ${category}.${name}`)
        // Theme-mode drift is real drift even when the default value is unchanged.
        const cModes = c.modes ?? {}
        const fModes = f.modes ?? {}
        for (const mode of new Set([...Object.keys(cModes), ...Object.keys(fModes)])) {
          const cv = ownEntry(cModes, mode)
          const fv = ownEntry(fModes, mode)
          const committedSource = ownEntry(c.modeSources ?? {}, mode)
          const freshSource = ownEntry(f.modeSources ?? {}, mode)
          const committedAdapter = committedSource?.adapter ?? c.source?.adapter ?? ""
          const freshAdapter = freshSource?.adapter ?? f.source?.adapter ?? ""
          if (cv === undefined) {
            const detail = fv === null ? mode : `${mode}: ${fv}`
            changes.push(`token mode added: ${category}.${name} (${detail})`)
          } else if (fv === undefined) {
            const detail = cv === null ? mode : `${mode}: ${cv}`
            if (!failed.has(committedAdapter)) changes.push(`token mode removed: ${category}.${name} (${detail})`)
          } else if (!failed.has(committedAdapter) && !failed.has(freshAdapter)) {
            changes.push(
              ...compareTokenSlot({
                category,
                name,
                mode,
                committed: { value: cv, source: committedSource },
                fresh: { value: fv, source: freshSource }
              })
            )
          }
        }
      }
    }
  }

  const identity = compareComponentIdentity({ committed, fresh, failedSources: failed })
  changes.push(...identity.changes)
  changes.push(
    ...compareComponentApi({
      committed,
      fresh,
      pairs: identity.pairs,
      failedSources: failed
    })
  )
  changes.push(
    ...compareComponentRelationships({
      committed,
      fresh,
      pairs: identity.pairs,
      rekeys: identity.rekeys,
      failedSources: failed
    })
  )

  for (const [id, component] of Object.entries(committed.components)) {
    const next = Object.getOwnPropertyDescriptor(fresh.components, id)?.value
    if (!next || failed.has(component.source.adapter) || failed.has(next.source.adapter)) continue
    for (const field of ["classification", "rationale", "guidanceOrigin"] as const) {
      if (!guidanceEquivalent(component[field], next[field], field === "classification"))
        changes.push(`component ${field} changed: ${id}`)
    }
  }
  if (
    !guidanceEquivalent(semanticGuidanceHealth(committed.guidanceHealth), semanticGuidanceHealth(fresh.guidanceHealth))
  )
    changes.push("guidance health changed")

  if (!comparisonDiagnosticsEquivalent(committed.comparisonDiagnostics, fresh.comparisonDiagnostics)) {
    changes.push("component comparison diagnostics changed")
  }

  return changes
}

function comparisonDiagnosticsEquivalent(
  left: PrimitivContract["comparisonDiagnostics"],
  right: PrimitivContract["comparisonDiagnostics"]
): boolean {
  return JSON.stringify(canonicalComparisonDiagnostics(left)) === JSON.stringify(canonicalComparisonDiagnostics(right))
}

const COMPARISON_DIAGNOSTIC_REASONS = [
  "ambiguous-identity",
  "within-adapter-disagreement",
  "incomplete-formal-evidence",
  "unsupported-type-vocabulary",
  "participant-bound-exceeded"
] as const

function canonicalComparisonDiagnostics(
  diagnostics: PrimitivContract["comparisonDiagnostics"]
): NonNullable<PrimitivContract["comparisonDiagnostics"]> {
  if (!diagnostics || diagnostics.total === 0) return EMPTY_COMPARISON_DIAGNOSTICS
  const byReason: NonNullable<PrimitivContract["comparisonDiagnostics"]>["byReason"] = {}
  for (const reason of COMPARISON_DIAGNOSTIC_REASONS) {
    const count = diagnostics.byReason[reason]
    if (count !== undefined) byReason[reason] = count
  }
  const items = diagnostics.items
    .map((item) => ({
      type: item.type,
      reason: item.reason,
      ...(item.name === undefined ? {} : { name: item.name }),
      ...(item.adapters === undefined ? {} : { adapters: [...item.adapters].sort(compareIds) }),
      ...(item.componentIds === undefined ? {} : { componentIds: [...item.componentIds].sort(compareIds) }),
      ...(item.fieldPath === undefined ? {} : { fieldPath: [...item.fieldPath] })
    }))
    .sort((a, b) => compareIds(JSON.stringify(a), JSON.stringify(b)))
  return { total: diagnostics.total, truncated: diagnostics.truncated, byReason, items }
}

const COMPARISON_DIAGNOSTIC_MESSAGES: Record<
  NonNullable<PrimitivContract["comparisonDiagnostics"]>["items"][number]["reason"],
  string
> = {
  "ambiguous-identity": "Multiple components matched this identity.",
  "within-adapter-disagreement": "The same source provided conflicting values.",
  "incomplete-formal-evidence": "The declared prop information is incomplete.",
  "unsupported-type-vocabulary": "The source’s prop type could not be mapped to a supported comparison type.",
  "participant-bound-exceeded": "The comparison includes more components than the supported limit."
}

function formatComparisonDiagnostic(
  diagnostic: NonNullable<PrimitivContract["comparisonDiagnostics"]>["items"][number]
): string[] {
  const identityParts: string[] = []
  if (diagnostic.name) identityParts.push(safeDisplayText(diagnostic.name, 128))
  if (diagnostic.fieldPath?.length) {
    identityParts.push(formatComponentFieldPath(diagnostic.fieldPath))
  }
  const context: string[] = []
  if (diagnostic.adapters?.length)
    context.push(diagnostic.adapters.map((value) => safeDisplayText(value, 128)).join(", "))
  if (diagnostic.componentIds?.length) {
    context.push(diagnostic.componentIds.map((value) => safeDisplayText(value, 128)).join(", "))
  }
  const label = `${identityParts.join(" · ")}${context.length ? ` (${context.join("; ")})` : ""}`
  return [
    ...(label ? [safeDisplayText(`  ${label}`, 1_024)] : []),
    safeDisplayText(`  Could not compare: ${COMPARISON_DIAGNOSTIC_MESSAGES[diagnostic.reason]}`, 1_024)
  ]
}

interface ComponentPair {
  committedId: string
  freshId: string
}

interface ComponentIdentityResult {
  changes: string[]
  pairs: ComponentPair[]
  rekeys: Map<string, string>
}

function compareComponentIdentity(params: {
  committed: PrimitivContract
  fresh: PrimitivContract
  failedSources: Set<string>
}): ComponentIdentityResult {
  const { committed, fresh, failedSources } = params
  const committedIds = new Set(Object.keys(committed.components))
  const freshIds = new Set(Object.keys(fresh.components))
  const pairs: ComponentPair[] = Object.keys(committed.components)
    .filter((id) => freshIds.has(id))
    .map((id) => ({ committedId: id, freshId: id }))
  const changes: string[] = []
  const rekeys = new Map<string, string>()
  const removed = Object.keys(committed.components)
    .filter((key) => !freshIds.has(key) && !failedSources.has(committed.components[key].source.adapter))
    .sort(compareIds)
  const added = Object.keys(fresh.components)
    .filter((key) => !committedIds.has(key))
    .sort(compareIds)

  // A removed/added pair sharing display name, adapter, and file is the same component
  // under the 0.2 → 0.3 qualified-id migration. Keep this matching rule in one place so
  // relationship comparisons can use the same logical component pair.
  const consumed = new Set<string>()
  for (const oldKey of removed) {
    const committedComponent = committed.components[oldKey]
    const matches = added.filter((newKey) => {
      if (consumed.has(newKey)) return false
      const freshComponent = fresh.components[newKey]
      return (
        (freshComponent.displayName ?? freshComponent.name) ===
          (committedComponent.displayName ?? committedComponent.name) &&
        freshComponent.source.adapter === committedComponent.source.adapter &&
        (freshComponent.source.file ?? "") === (committedComponent.source.file ?? "")
      )
    })
    if (matches.length === 1) {
      const newKey = matches[0]
      consumed.add(newKey)
      rekeys.set(oldKey, newKey)
      pairs.push({ committedId: oldKey, freshId: newKey })
      changes.push(`component re-keyed: ${oldKey} → ${newKey}`)
    } else {
      changes.push(`component removed: ${oldKey}`)
    }
  }
  for (const newKey of added) {
    if (!consumed.has(newKey)) changes.push(`component added: ${newKey}`)
  }

  return { changes, pairs, rekeys }
}

function compareComponentRelationships(params: {
  committed: PrimitivContract
  fresh: PrimitivContract
  pairs: ComponentPair[]
  rekeys: Map<string, string>
  failedSources: Set<string>
}): string[] {
  const { committed, fresh, pairs, rekeys, failedSources } = params
  const changes: string[] = []
  const sortedPairs = [...pairs].sort((a, b) => compareIds(a.freshId, b.freshId))
  const previousIds = new Map([...rekeys].map(([previous, current]) => [current, previous]))
  for (const pair of sortedPairs) {
    const committedComponent = committed.components[pair.committedId]
    const freshComponent = fresh.components[pair.freshId]
    if (failedSources.has(committedComponent.source.adapter) || failedSources.has(freshComponent.source.adapter)) {
      continue
    }

    const committedUses = canonicalizeUses(committedComponent.uses, rekeys)
    const freshUses = freshComponent.uses ?? {}
    const targetIds = [...new Set([...Object.keys(committedUses), ...Object.keys(freshUses)])].sort(compareIds)
    for (const targetId of targetIds) {
      const committedCount = committedUses[targetId]
      const freshCount = ownEntry(freshUses, targetId)
      const committedTargetId = previousIds.get(targetId) ?? targetId
      const targetUnavailable =
        failedSources.has(ownEntry(committed.components, committedTargetId)?.source.adapter ?? "") ||
        failedSources.has(ownEntry(fresh.components, targetId)?.source.adapter ?? "")
      if (committedCount === undefined && freshCount !== undefined) {
        changes.push(
          `component use added: ${formatComponentFieldPath(["components", pair.freshId, "uses", targetId])} (${freshCount} site${freshCount === 1 ? "" : "s"})`
        )
      } else if (committedCount !== undefined && freshCount === undefined && !targetUnavailable) {
        changes.push(
          `component use removed: ${formatComponentFieldPath(["components", pair.freshId, "uses", targetId])}`
        )
      } else if (
        committedCount !== undefined &&
        freshCount !== undefined &&
        committedCount !== freshCount &&
        !targetUnavailable
      ) {
        changes.push(
          `component use count changed: ${formatComponentFieldPath(["components", pair.freshId, "uses", targetId])} (${committedCount} → ${freshCount})`
        )
      }
    }

    const committedSites = committedComponent.usage?.sites ?? 0
    const freshSites = freshComponent.usage?.sites ?? 0
    if (committedSites !== freshSites) {
      changes.push(
        `component usage changed: ${formatComponentFieldPath(["components", pair.freshId, "usage", "sites"])} (${committedSites} → ${freshSites} sites)`
      )
    }
  }
  return changes
}

function canonicalizeUses(
  uses: Record<string, number> | undefined,
  rekeys: Map<string, string>
): Record<string, number> {
  const canonical: Record<string, number> = Object.create(null)
  for (const [targetId, count] of Object.entries(uses ?? {})) {
    const canonicalId = rekeys.get(targetId) ?? targetId
    canonical[canonicalId] = (canonical[canonicalId] ?? 0) + count
  }
  return canonical
}

function compareTokenSlot({
  category,
  name,
  mode,
  committed,
  fresh
}: {
  category: string
  name: string
  mode?: string
  committed: { value: string | null; source?: Partial<SourceProvenance> }
  fresh: { value: string | null; source?: Partial<SourceProvenance> }
}): string[] {
  const changes: string[] = []
  const before = committed.source?.adapter === "figma" ? committed.source.metadata?.variableAlias : undefined
  const after = fresh.source?.adapter === "figma" ? fresh.source.metadata?.variableAlias : undefined
  const label = mode === undefined ? `${category}.${name}` : `${category}.${name} (${mode})`
  if (before?.id !== after?.id || before?.key !== after?.key) {
    changes.push(`token alias binding changed: ${label}`)
  }
  if (committed.value === null || fresh.value === null) {
    if (committed.value !== fresh.value) {
      changes.push(`token value resolution changed: ${label} (${fresh.value === null ? "unresolved" : "resolved"})`)
    }
  } else if (!valuesEquivalent(committed.value, fresh.value, category)) {
    const detail = `${committed.value} → ${fresh.value}`
    changes.push(
      mode === undefined
        ? `token value changed: ${category}.${name} (${detail})`
        : `token mode changed: ${category}.${name} (${mode}: ${detail})`
    )
  }
  return changes
}

function ownEntry<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.getOwnPropertyDescriptor(record, key)?.value as T | undefined
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

// Legacy drift detection (--fast): compares file mtimes against contract.generatedAt.
// Faster than rebuild but unreliable anywhere mtimes get reset — git checkouts,
// Docker mounts, fresh clones. Use only on machines where the user just edited
// a file and wants a near-instant pre-commit check.
function guidanceEvidenceComplete(health: PrimitivContract["guidanceHealth"]): boolean {
  return (
    health !== undefined &&
    !health.truncated &&
    health.sources.length > 0 &&
    health.sources.every(
      (source) => source.complete && ["ok", "absent"].includes(source.readState) && source.invalidEntries === 0
    ) &&
    Object.keys(health.byCode).every(
      (code) => code === "unknown-field" || code === "duplicate-intent" || code === "alias-conflict"
    )
  )
}

function semanticGuidanceHealth(health: PrimitivContract["guidanceHealth"]): unknown {
  // Rebuilding a legacy artifact with no authored guidance can establish ordinary absence.
  if (
    health?.total === 0 &&
    health.sources.length === 1 &&
    health.sources[0].selection === "default" &&
    health.sources[0].readState === "absent"
  )
    return undefined
  if (!health) return undefined
  return {
    ...health,
    sources: [...health.sources].sort((a, b) => compareIds(a.sourceId, b.sourceId)),
    items: health.items
      .map(({ message: _message, ...item }) => item)
      .sort((a, b) => compareIds(canonicalGuidanceText(a) ?? "", canonicalGuidanceText(b) ?? ""))
  }
}
// Iterative canonical JSON also accepts opaque legacy token extensions without recursive traversal.
function canonicalGuidanceText(value: unknown, normalizeIntents = false): string | undefined {
  if (value === undefined) return undefined
  const output: string[] = []
  const pending: Array<{ value?: unknown; literal?: string; field?: string }> = [{ value }]
  while (pending.length > 0) {
    const current = pending.pop()
    if (!current) break
    if (current.literal !== undefined) {
      output.push(current.literal)
      continue
    }
    const entry = current.value
    if (Array.isArray(entry)) {
      const entries = normalizeIntents && current.field === "intents" ? [...new Set(entry)].sort() : entry
      output.push("[")
      pending.push({ literal: "]" })
      for (let index = entries.length - 1; index >= 0; index--) {
        pending.push({ value: entries[index] ?? null })
        if (index > 0) pending.push({ literal: "," })
      }
    } else if (entry !== null && typeof entry === "object") {
      const entries = Object.entries(entry)
        .filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => compareIds(a, b))
      output.push("{")
      pending.push({ literal: "}" })
      for (let index = entries.length - 1; index >= 0; index--) {
        const [key, item] = entries[index]
        pending.push({ value: item, field: key })
        pending.push({ literal: `${JSON.stringify(key)}:` })
        if (index > 0) pending.push({ literal: "," })
      }
    } else output.push(JSON.stringify(entry) ?? "null")
  }
  return output.join("")
}
function guidanceEquivalent(left: unknown, right: unknown, normalizeIntents = false): boolean {
  return canonicalGuidanceText(left, normalizeIntents) === canonicalGuidanceText(right, normalizeIntents)
}

async function detectDriftByMtime(
  config: PrimitivConfig,
  configPath: string,
  threshold: Date,
  health: PrimitivContract["guidanceHealth"]
): Promise<{ isStale: boolean; changes: string[]; guidanceVerified: boolean }> {
  const newerFiles = await findSourceFilesNewerThan(config, configPath, threshold)
  const changes = newerFiles.map((f) => `source modified: ${f}`)
  const configStat = statOrUndefined(configPath)
  if (!configStat || configStat.mtime > threshold) changes.push("guidance config modified")
  const configDir = path.dirname(configPath)
  if (config.rationale?.path !== undefined && typeof config.rationale.path !== "string") {
    return { isStale: changes.length > 0, changes, guidanceVerified: false }
  }
  const selectedPath = path.resolve(configDir, config.rationale?.path || DEFAULT_GUIDANCE_PATH)
  const relative = path.relative(configDir, selectedPath).split(path.sep).join("/")
  let guidanceVerified =
    health !== undefined && !relative.split("/").includes("..") && config.rationale?.inline === undefined
  const selected = health?.sources.find((source) => source.sourceId === `sidecar:${relative}`)
  let selectedStat: fs.Stats | undefined
  let observedLeaf = false
  try {
    const leaf = fs.lstatSync(selectedPath)
    observedLeaf = true
    if (leaf.isSymbolicLink()) guidanceVerified = false
    selectedStat = fs.statSync(selectedPath)
    const realRelative = path.relative(fs.realpathSync(configDir), fs.realpathSync(selectedPath))
    if (path.isAbsolute(realRelative) || realRelative === ".." || realRelative.startsWith(`..${path.sep}`))
      guidanceVerified = false
  } catch (error) {
    const missing = typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT"
    if (!missing || observedLeaf) guidanceVerified = false
  }
  if (health?.sources.some((source) => source.selection === "inline") !== (config.rationale?.inline !== undefined))
    guidanceVerified = false
  if (!selected) guidanceVerified = false
  else if (selected.selection !== (config.rationale?.path ? "configured" : "default")) guidanceVerified = false
  else if (!selectedStat) {
    if (selected.readState !== "absent" || selected.selection === "configured" || config.rationale?.path)
      changes.push("selected guidance file missing or deleted")
  } else if (!selectedStat.isFile()) guidanceVerified = false
  else if (selected.readState === "absent" || selectedStat.mtime > threshold)
    changes.push("selected guidance file modified or added")
  if (!configStat || changes.some((change) => change.includes("guidance"))) guidanceVerified = false
  return { isStale: changes.length > 0, changes, guidanceVerified }
}

async function findSourceFilesNewerThan(
  config: PrimitivConfig,
  configPath: string,
  threshold: Date
): Promise<string[]> {
  // Figma/Storybook sources are remote — we can't check mtimes. Only codebase sources are verifiable.
  if (!config.sources.codebase) return []

  const configDir = path.dirname(configPath)
  const codebaseRoot = path.resolve(configDir, config.sources.codebase.root)
  const newer: string[] = []
  const ignore = sourceIgnorePatterns({ ...config.sources.codebase, root: codebaseRoot })

  for (const pattern of config.sources.codebase.patterns) {
    const matches = await glob(pattern, {
      cwd: codebaseRoot,
      ignore,
      // Directories match source patterns on name alone (`node_modules/ipaddr.js` vs
      // `**/*.js`); stat'ing one and treating it as a source file is meaningless.
      nodir: true,
      absolute: false
    })
    for (const file of matches) {
      // A file can vanish between the glob and the stat. Treat it as changed rather
      // than crashing: something moved under us, which is exactly what staleness means.
      const stat = statOrUndefined(path.resolve(codebaseRoot, file))
      if (stat === undefined || stat.mtime > threshold) {
        newer.push(file)
        if (newer.length >= MAX_DETECTED_NEWER_FILES) return newer
      }
    }
  }

  return newer
}

function decideStatus(params: {
  isStale: boolean
  hasUnresolvedConflicts: boolean
  conflictPolicy: PrimitivConfig["governance"]["onConflict"]
  hasViolations: boolean
  hasFailedSources: boolean
  guidanceVerified: boolean
  strict: boolean
}): {
  status: VerifyStatus
  exitCode: VerifyExitCode
} {
  // Precedence: data integrity (conflicts) > completeness (failed sources, --strict only)
  // > usage (violations) > freshness (stale). A failed source is warn-and-continue by
  // default — codebase is usually the source of truth and a transient Storybook outage
  // shouldn't fail every build — but under --strict an incomplete picture is a failure.
  // Keep unresolved conflicts as the primary status for compatibility, while the
  // configured governance policy controls whether they fail verify. Other findings
  // still determine the exit code when conflicts are warn-only.
  if (params.hasUnresolvedConflicts && (params.strict || params.conflictPolicy === "error")) {
    return { status: "unresolved-conflicts", exitCode: 2 }
  }
  if (params.strict && params.hasFailedSources) return { status: "source-scan-failed", exitCode: 2 }
  if (params.hasViolations) {
    return {
      status: params.hasUnresolvedConflicts ? "unresolved-conflicts" : "token-misuse-detected",
      exitCode: params.strict ? 2 : 1
    }
  }
  if (params.isStale) {
    return { status: params.hasUnresolvedConflicts ? "unresolved-conflicts" : "stale", exitCode: params.strict ? 2 : 1 }
  }
  if (!params.guidanceVerified)
    return {
      status: params.hasUnresolvedConflicts ? "unresolved-conflicts" : "guidance-unverified",
      exitCode: params.strict ? 2 : 0
    }
  if (params.hasUnresolvedConflicts) return { status: "unresolved-conflicts", exitCode: 0 }
  return { status: "clean", exitCode: 0 }
}

function formatAge(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)}m`
  if (hours < 24) return `${hours.toFixed(1)}h`
  return `${(hours / 24).toFixed(1)}d`
}

// Returns undefined when the path is gone — the caller decides what a vanished file means.
// Any other stat error still throws.
function statOrUndefined(absPath: string): fs.Stats | undefined {
  try {
    return fs.statSync(absPath)
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code: unknown }).code === "ENOENT") {
      return undefined
    }
    throw err
  }
}

// Re-exported so callers can narrow a result's conflict list without importing the full types module.
export type { Conflict }
