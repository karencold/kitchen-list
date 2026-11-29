import { parseItemLine } from '../src/format/parseItemLine'
import { parseList } from '../src/format/parseList'
import type { Locale } from '../src/locale'
import { defaultSections } from '../src/model/defaults'
import { stateProblems } from '../src/model/integrity'
import { EMPTY_STATE, type Id, type Op, type OpDraft, type OpOf, type State } from '../src/model/schemas'
import { applyOp } from '../src/ops/applyOp'
import { planAdd } from '../src/planning/planAdd'
import { invertImport, planImport, type ImportOptions } from '../src/planning/planImport'
import { productByName } from '../src/selectors'

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}

/**
 * A deterministic dispatcher for reducer tests: sequential ids, a clock that
 * ticks one second per op, deep-frozen states (any mutation throws), and an
 * integrity check after every op.
 */
export class Harness {
  state: State = deepFreeze(EMPTY_STATE)
  readonly log: Op[] = []
  private idCounter = 0
  private time = Date.parse('2026-11-29T10:00:00.000Z')

  newId = (): Id => `id-${String(++this.idCounter).padStart(4, '0')}`

  now(): string {
    this.time += 1000
    return new Date(this.time).toISOString()
  }

  dispatch<T extends OpDraft>(draft: T): OpOf<T['type']> {
    const op = { op_id: this.newId(), client_ts: this.now(), ...draft } as unknown as OpOf<T['type']>
    this.state = deepFreeze(applyOp(this.state, op))
    this.log.push(op)
    const problems = stateProblems(this.state)
    if (problems.length > 0) throw new Error(`integrity after ${op.type}: ${problems.join('; ')}`)
    return op
  }

  seed(locale: Locale = 'en'): this {
    this.dispatch({ type: 'sections.seed', payload: { sections: defaultSections(locale, this.newId) } })
    return this
  }

  section(name: string): Id {
    const section = Object.values(this.state.sections).find((s) => s.name === name)
    if (!section) throw new Error(`no section ${name}`)
    return section.id
  }

  product(name: string): Id {
    const product = productByName(this.state, name)
    if (!product) throw new Error(`no product ${name}`)
    return product.id
  }

  /** The open item of a product (pending or unavailable). */
  item(name: string) {
    const productId = this.product(name)
    const item = Object.values(this.state.items).find(
      (i) => i.product_id === productId && i.deleted_at === null && i.status !== 'taken',
    )
    if (!item) throw new Error(`no open item for ${name}`)
    return item
  }

  add(text: string) {
    const parsed = parseItemLine(text)
    if (!parsed) throw new Error(`unparseable: ${text}`)
    const plan = planAdd(this.state, { parsed, raw: text }, { item: this.newId(), product: this.newId(), alias: this.newId() })
    if (plan.kind === 'add' || plan.kind === 'merge') this.dispatch(plan.draft)
    return plan
  }

  import(text: string, options: Partial<ImportOptions> = {}) {
    const plan = planImport(
      this.state,
      parseList(text),
      { includeChecked: false, excludedLines: new Set(), ...options },
      this.newId,
    )
    const op = plan.isEmpty ? null : this.dispatch({ type: 'items.import', payload: plan.payload })
    return { plan, op }
  }

  undo(op: OpOf<'items.import'>) {
    return this.dispatch({ type: 'items.import_undo', payload: invertImport(op) })
  }
}
