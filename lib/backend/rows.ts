import type {Database} from '../database.types'

// PLAN.md Sprint 5.5a/c — the row shapes lib/backend reads, taken from the generated schema (lib/database.types.ts,
// written by `pnpm db:types`) instead of hand-written copies of the columns. The Supabase clients are still untyped, so
// each query names the shape it returns here and ./errors passes the row through unchanged.

type Tables=Database['public']['Tables']
type Views=Database['public']['Views']
type Functions=Database['public']['Functions']

/** A whole table row. */
export type Row<T extends keyof Tables>=Tables[T]['Row']
/** The columns one read selects: what the query promises, no more. */
export type Cols<T extends keyof Tables,K extends keyof Tables[T]['Row']>=Pick<Tables[T]['Row'],K>
/** A view row as the app reads it: the generator marks every view column nullable. */
export type ViewRow<T extends keyof Views>={[K in keyof Views[T]['Row']]-?:NonNullable<Views[T]['Row'][K]>}
/** One row of a set-returning function (public.admin_*). */
export type FunctionRow<T extends keyof Functions>=Functions[T]['Returns'] extends (infer R)[]?R:never
/** An id-only probe (`select('id')`), for calls where the table varies. */
export type IdRow={id:string}
