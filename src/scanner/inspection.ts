import * as fs from "node:fs"
import * as path from "node:path"
import { escape as escapeGlob, glob } from "glob"
import { safeDisplayText } from "../safe-display"
import { hasUnsafeIdentifierCodePoint, isSafeNonEmptyIdentifier } from "../safe-identifier"
import { sourceIgnorePatterns } from "../source-files"
import type {
  CodebaseGuide,
  CodebaseInspection,
  CodebaseSource,
  ComponentMap,
  SourceProvenance,
  TokenMap,
  TokenRedefinition
} from "../types"

const MAX_INSPECTED_FILES = 500
const MAX_GUIDE_CANDIDATES = 256
const MAX_GUIDE_DIRECTORIES = 256
const MAX_GUIDE_BYTES = 128 * 1024
const MAX_GUIDE_RELATIONSHIPS = 32
const CODE_EXTENSION = /\.(?:css|ts|tsx|jsx)$/
const MARKDOWN_EXTENSION = /\.mdx?$/i

export async function inspectCodebase(options: {
  repositoryRoot: string
  source: CodebaseSource
  files: string[]
  components: ComponentMap
  tokens: TokenMap
  redefinitions: TokenRedefinition[]
}): Promise<CodebaseInspection> {
  const { repositoryRoot, source, files, components, tokens, redefinitions } = options
  const ignore = sourceIgnorePatterns(source)
  const root = relativeToRepository(repositoryRoot, source.root)
  const result: CodebaseInspection = {
    root,
    patterns: source.patterns,
    ignore,
    files: [],
    filesTruncated: false,
    guides: { status: "ok", items: [] }
  }
  if (root === null) {
    result.guides.status = "partial"
    return result
  }

  let realRepository: string
  try {
    realRepository = fs.realpathSync(repositoryRoot)
  } catch {
    result.guides.status = "partial"
    return result
  }
  const repositoryFiles = new Map<string, string>()
  for (const file of files) {
    if (!CODE_EXTENSION.test(file)) continue
    const verified = verifiedRepositoryFile({
      repositoryRoot,
      realRepository,
      filename: path.resolve(source.root, file)
    })
    if (verified) repositoryFiles.set(file, verified)
    else result.filesTruncated = true
  }

  result.files = [...repositoryFiles.values()].slice(0, MAX_INSPECTED_FILES)
  result.filesTruncated ||= repositoryFiles.size > MAX_INSPECTED_FILES

  function attach(provenance: SourceProvenance) {
    if (provenance.adapter !== "codebase" || provenance.file === undefined) return
    const file = repositoryFiles.get(provenance.file)
    if (file) provenance.repositoryFile = file
  }

  for (const component of Object.values(components)) attach(component.source)
  for (const category of Object.values(tokens)) {
    for (const token of Object.values(category)) {
      attach(token.source)
      for (const mode of Object.values(token.modeSources ?? {})) attach(mode)
    }
  }
  for (const definition of redefinitions) {
    attach(definition.kept.source)
    for (const discarded of definition.discarded) attach(discarded.source)
  }

  const byPath = new Map<string, string[]>()
  const directories = new Set<string>()
  for (const [id, component] of Object.entries(components)) {
    if (
      component.source.repositoryFile === undefined ||
      component.source.file === undefined ||
      !isSafeNonEmptyIdentifier(id)
    )
      continue
    const location = component.source.repositoryFile
    const ids = byPath.get(location) ?? []
    ids.push(id)
    byPath.set(location, ids)
    directories.add(path.posix.dirname(component.source.file.split(path.sep).join("/")))
  }

  const candidates = new Set(files.filter((file) => MARKDOWN_EXTENSION.test(file)))
  const selectedDirectories = [...directories].sort().slice(0, MAX_GUIDE_DIRECTORIES)
  if (selectedDirectories.length < directories.size) result.guides.status = "partial"
  for (const directory of selectedDirectories) {
    if (candidates.size > MAX_GUIDE_CANDIDATES) break
    const prefix = directory === "." ? "" : `${escapeGlob(directory)}/`
    try {
      const siblings = await glob(`${prefix}*.{md,mdx}`, { cwd: source.root, ignore, nodir: true })
      for (const file of siblings.sort()) {
        candidates.add(file)
        if (candidates.size > MAX_GUIDE_CANDIDATES) break
      }
    } catch {
      result.guides.status = "partial"
    }
  }
  if (candidates.size > MAX_GUIDE_CANDIDATES) result.guides.status = "partial"

  const byStem = componentStems(byPath)
  for (const file of [...candidates].sort().slice(0, MAX_GUIDE_CANDIDATES)) {
    const filename = path.resolve(source.root, file)
    const location = verifiedRepositoryFile({ repositoryRoot, realRepository, filename })
    if (!location) {
      result.guides.status = "partial"
      continue
    }
    try {
      const content = readGuide(filename)
      if (content === null) {
        result.guides.status = "partial"
        continue
      }
      const guide = describeGuide({ location, content, byPath, byStem })
      if (guide.components.length > MAX_GUIDE_RELATIONSHIPS) {
        result.guides.status = "partial"
        guide.components = guide.components.slice(0, MAX_GUIDE_RELATIONSHIPS)
      }
      result.guides.items.push(guide)
    } catch {
      result.guides.status = "partial"
    }
  }
  return result
}

function relativeToRepository(repositoryRoot: string, filename: string): string | null {
  const relative = path.relative(repositoryRoot, filename)
  if (path.isAbsolute(relative) || relative === ".." || relative.startsWith(`..${path.sep}`)) return null
  const normalized = relative.split(path.sep).join("/")
  if (normalized.includes("\\") || /^[a-z]:/i.test(normalized) || hasUnsafeIdentifierCodePoint(normalized)) return null
  return normalized || "."
}

function verifiedRepositoryFile(options: { repositoryRoot: string; realRepository: string; filename: string }) {
  const { repositoryRoot, realRepository, filename } = options
  const relative = relativeToRepository(repositoryRoot, filename)
  if (!relative || relative === ".") return null
  try {
    if (!fs.lstatSync(filename).isFile()) return null
    return fs.realpathSync(filename) === path.resolve(realRepository, relative) ? relative : null
  } catch {
    return null
  }
}

function readGuide(filename: string): string | null {
  const descriptor = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW)
  try {
    const stat = fs.fstatSync(descriptor)
    if (!stat.isFile() || stat.size > MAX_GUIDE_BYTES) return null
    const buffer = Buffer.alloc(stat.size + 1)
    const bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, 0)
    return bytesRead === stat.size ? buffer.toString("utf-8", 0, bytesRead) : null
  } finally {
    fs.closeSync(descriptor)
  }
}

function componentStems(byPath: Map<string, string[]>) {
  const stems = new Map<string, string[]>()
  for (const [file, ids] of byPath) {
    const stem = file.slice(0, -path.posix.extname(file).length)
    stems.set(stem, [...(stems.get(stem) ?? []), ...ids])
  }
  return stems
}

function describeGuide(options: {
  location: string
  content: string
  byPath: Map<string, string[]>
  byStem: Map<string, string[]>
}): CodebaseGuide {
  const { location, content, byPath, byStem } = options
  const relationships = new Map<string, CodebaseGuide["components"][number]["evidence"]>()
  let heading: string | undefined
  let fence: string | undefined
  for (const line of content.replace(/<!--[\s\S]*?(?:-->|$)/g, "").split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence !== undefined) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = undefined
      }
      continue
    }
    if (marker) {
      fence = marker[1]
      continue
    }
    if (/^(?: {4}|\t)/.test(line)) continue

    const inline = line.replace(/(`+).*?\1/g, "")
    heading ??= /^ {0,3}#[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/.exec(line)?.[1]
    for (const match of inline.matchAll(
      /(?<!!)(?<!\\)\[[^\]\n]*\]\([ \t]*(?:<([^>\n]+)>|([^\s)]+?))(?:[ \t]+(?:"[^"]*"|'[^']*'))?[ \t]*\)/g
    )) {
      const target = linkedPath(location, match[1] ?? match[2])
      if (target === null) continue
      const ids = byPath.get(target) ?? byStem.get(target)
      if (ids?.length === 1) relationships.set(ids[0], "file-link")
      if (relationships.size > MAX_GUIDE_RELATIONSHIPS) break
    }
    if (relationships.size > MAX_GUIDE_RELATIONSHIPS) break
  }
  const stem = location.replace(MARKDOWN_EXTENSION, "")
  if (relationships.size === 0) {
    const ids = byStem.get(stem)
    if (ids?.length === 1) relationships.set(ids[0], "companion")
  }
  return {
    path: location,
    title: safeDisplayText(heading?.trim() || path.posix.basename(stem) || path.posix.basename(location), 200),
    components: [...relationships].map(([componentId, evidence]) => ({ componentId, evidence }))
  }
}

function linkedPath(guide: string, link: string): string | null {
  const raw = link.split(/[?#]/, 1)[0]
  if (!raw) return null
  let relative: string
  try {
    relative = decodeURIComponent(raw)
  } catch {
    return null
  }
  if (relative.includes("\\") || relative.includes(":") || relative.startsWith("/")) return null
  const target = path.posix.join(path.posix.dirname(guide), relative)
  return target === ".." || target.startsWith("../") ? null : target
}
