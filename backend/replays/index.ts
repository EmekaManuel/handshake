// Written by scripts/record-replay.ts. Static imports, so serverless bundlers include the data.
import type { Replay } from '../src/replay.js'
import r0 from './libra-20250215.json' with { type: 'json' }

/** Newest first. */
export const replays: Replay[] = [r0 as Replay]
