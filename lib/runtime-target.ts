import {isDemoTarget} from './env-guard.mjs'
import {USE_MOCKS,REVIEW} from './config'
// F-04 — the runtime half of the guard. `REVIEW` and `USE_MOCKS` are fixed when the app is built; DEPLOY_TARGET
// here is read when it runs. Both must allow the demo, so a preview build started with production settings (or
// with none) has no review identities, no mock security code and no mock data. Server only: the browser has no DEPLOY_TARGET.
const demoRuntime=()=>isDemoTarget(process.env.DEPLOY_TARGET)
export const mocksOn=()=>USE_MOCKS&&demoRuntime()
export const reviewOn=()=>REVIEW&&demoRuntime()
