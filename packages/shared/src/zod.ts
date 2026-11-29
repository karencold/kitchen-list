import { z } from 'zod'

// Zod 4's JIT compiles validators with `new Function`. Under the app's CSP
// (no 'unsafe-eval') that is reported as a violation on the first object parse,
// so it must run jitless (SPEC §3, §7). Every schema imports `z` from here.
z.config({ jitless: true })

export { z }
