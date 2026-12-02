import { z } from "zod"
import { FIGMA_MAX_METADATA_STRING_BYTES } from "./sources/figma/limits"

const aliasIdentifierSchema = z
  .string()
  .min(1)
  .max(FIGMA_MAX_METADATA_STRING_BYTES)
  .refine((value) => value.trim().length > 0 && Buffer.byteLength(value, "utf8") <= FIGMA_MAX_METADATA_STRING_BYTES)

export const figmaAliasBindingSchema = z.looseObject({
  id: aliasIdentifierSchema,
  key: aliasIdentifierSchema.optional()
})

export const unresolvedFigmaAliasSourceSchema = z.looseObject({
  adapter: z.literal("figma"),
  metadata: z.looseObject({
    variableAlias: figmaAliasBindingSchema
  })
})
