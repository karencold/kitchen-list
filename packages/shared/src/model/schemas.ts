import { z } from '../zod'

// Entities mirror the IndexedDB stores and the future server tables (SPEC §4).

export const IdSchema = z.string().min(1).max(64)
export const TimestampSchema = z.iso.datetime()
export const NameSchema = z.string().trim().min(1).max(200)
export const NoteSchema = z.string().max(1000)
export const BaseUnitSchema = z.enum(['g', 'ml', 'pcs'])
export const QuantitySchema = z.number().positive().finite()
export const ItemStatusSchema = z.enum(['pending', 'taken', 'unavailable'])
export const AddedViaSchema = z.enum(['manual', 'import', 'mcp'])

export const SectionSchema = z.object({
  id: IdSchema,
  name: NameSchema,
  sort_order: z.number().int().nonnegative(),
  is_fallback: z.boolean(),
})

export const ProductSchema = z.object({
  id: IdSchema,
  name: NameSchema,
  section_id: IdSchema,
  default_unit: BaseUnitSchema.nullable(),
  use_count: z.number().int().nonnegative(),
  last_used_at: TimestampSchema.nullable(),
})

export const ProductAliasSchema = z.object({
  id: IdSchema,
  product_id: IdSchema,
  alias_norm: z.string().min(1).max(200),
  source: z.enum(['import', 'manual']),
})

export const ItemSchema = z.object({
  id: IdSchema,
  product_id: IdSchema,
  quantity: QuantitySchema.nullable(),
  unit: BaseUnitSchema.nullable(),
  note: NoteSchema.nullable(),
  status: ItemStatusSchema,
  added_via: AddedViaSchema,
  taken_at: TimestampSchema.nullable(),
  trip_id: IdSchema.nullable(),
  deleted_at: TimestampSchema.nullable(),
  created_at: TimestampSchema,
  updated_at: TimestampSchema,
})

export const TripLineSchema = z.object({
  product_id: IdSchema,
  name: NameSchema,
  section_name: NameSchema,
  quantity: QuantitySchema.nullable(),
  unit: BaseUnitSchema.nullable(),
  note: NoteSchema.nullable(),
  outcome: z.enum(['taken', 'unavailable', 'pending']),
})

export const TripSchema = z.object({
  id: IdSchema,
  started_at: TimestampSchema,
  finished_at: TimestampSchema.nullable(),
  /** Result snapshot, written by `trip.finish` (SPEC §4). */
  lines: z.array(TripLineSchema).nullable(),
})

/** The whole persisted list state. Structural only; see `stateProblems` for integrity. */
export const StateShapeSchema = z.object({
  sections: z.record(IdSchema, SectionSchema),
  products: z.record(IdSchema, ProductSchema),
  aliases: z.record(IdSchema, ProductAliasSchema),
  items: z.record(IdSchema, ItemSchema),
  trips: z.record(IdSchema, TripSchema),
})

export type BaseUnitValue = z.infer<typeof BaseUnitSchema>
export type ItemStatus = z.infer<typeof ItemStatusSchema>
export type AddedVia = z.infer<typeof AddedViaSchema>
export type Section = z.infer<typeof SectionSchema>
export type Product = z.infer<typeof ProductSchema>
export type ProductAlias = z.infer<typeof ProductAliasSchema>
export type Item = z.infer<typeof ItemSchema>
export type TripLine = z.infer<typeof TripLineSchema>
export type TripOutcome = TripLine['outcome']
export type Trip = z.infer<typeof TripSchema>
export type State = z.infer<typeof StateShapeSchema>
export type Id = string
export type Timestamp = string

export const EMPTY_STATE: State = Object.freeze({
  sections: {},
  products: {},
  aliases: {},
  items: {},
  trips: {},
}) as State

// ---- Ops (SPEC §4 "Ops (Phase 1)") ------------------------------------------

/** Fields an item gets at creation; timestamps come from the op's `client_ts`. */
export const NewItemSchema = z.object({
  id: IdSchema,
  product_id: IdSchema,
  quantity: QuantitySchema.nullable(),
  unit: BaseUnitSchema.nullable(),
  note: NoteSchema.nullable(),
  status: z.enum(['pending', 'unavailable']),
  added_via: AddedViaSchema,
})

export const NewProductSchema = z.object({
  id: IdSchema,
  name: NameSchema,
  section_id: IdSchema,
  default_unit: BaseUnitSchema.nullable(),
})

export const ItemFieldsSchema = z.object({
  quantity: QuantitySchema.nullable(),
  unit: BaseUnitSchema.nullable(),
  note: NoteSchema.nullable(),
})

const envelope = { op_id: IdSchema, client_ts: TimestampSchema }

export const OpSchema = z.discriminatedUnion('type', [
  z.object({
    ...envelope,
    type: z.literal('sections.seed'),
    payload: z.object({ sections: z.array(SectionSchema) }),
  }),
  z.object({ ...envelope, type: z.literal('section.add'), payload: z.object({ id: IdSchema, name: NameSchema }) }),
  z.object({ ...envelope, type: z.literal('section.rename'), payload: z.object({ id: IdSchema, name: NameSchema }) }),
  z.object({ ...envelope, type: z.literal('sections.reorder'), payload: z.object({ ids: z.array(IdSchema) }) }),
  z.object({ ...envelope, type: z.literal('section.delete'), payload: z.object({ id: IdSchema }) }),
  z.object({
    ...envelope,
    type: z.literal('product.update'),
    payload: z.object({
      id: IdSchema,
      section_id: IdSchema.optional(),
      default_unit: BaseUnitSchema.nullable().optional(),
    }),
  }),
  z.object({
    ...envelope,
    type: z.literal('item.add'),
    payload: z.object({
      item: NewItemSchema,
      product: NewProductSchema.optional(),
      alias: ProductAliasSchema.optional(),
    }),
  }),
  z.object({
    ...envelope,
    type: z.literal('item.update'),
    payload: z.object({
      id: IdSchema,
      quantity: QuantitySchema.nullable().optional(),
      unit: BaseUnitSchema.nullable().optional(),
      note: NoteSchema.nullable().optional(),
    }),
  }),
  z.object({
    ...envelope,
    type: z.literal('item.set_status'),
    payload: z.object({ id: IdSchema, status: ItemStatusSchema, trip_id: IdSchema.optional() }),
  }),
  z.object({ ...envelope, type: z.literal('item.delete'), payload: z.object({ id: IdSchema }) }),
  z.object({
    ...envelope,
    type: z.literal('items.import'),
    payload: z.object({
      sections: z.array(z.object({ id: IdSchema, name: NameSchema })),
      products: z.array(NewProductSchema),
      aliases: z.array(ProductAliasSchema),
      items: z.array(NewItemSchema),
      merges: z.array(z.object({ item_id: IdSchema, before: ItemFieldsSchema, after: ItemFieldsSchema })),
    }),
  }),
  z.object({
    ...envelope,
    type: z.literal('items.import_undo'),
    payload: z.object({
      import_op_id: IdSchema,
      item_ids: z.array(IdSchema),
      restores: z.array(ItemFieldsSchema.extend({ item_id: IdSchema })),
      product_ids: z.array(IdSchema),
      alias_ids: z.array(IdSchema),
      section_ids: z.array(IdSchema),
    }),
  }),
  z.object({ ...envelope, type: z.literal('trip.finish'), payload: z.object({ trip_id: IdSchema }) }),
  z.object({ ...envelope, type: z.literal('state.replace'), payload: z.object({ state: StateShapeSchema }) }),
])

export type NewItem = z.infer<typeof NewItemSchema>
export type NewProduct = z.infer<typeof NewProductSchema>
export type ItemFields = z.infer<typeof ItemFieldsSchema>
export type Op = z.infer<typeof OpSchema>
export type OpType = Op['type']
export type OpOf<T extends OpType> = Extract<Op, { type: T }>
export type PayloadOf<T extends OpType> = OpOf<T>['payload']
/** An op before it gets its `op_id` and `client_ts` from the dispatcher. */
export type OpDraft = { [T in OpType]: { type: T; payload: PayloadOf<T> } }[OpType]
