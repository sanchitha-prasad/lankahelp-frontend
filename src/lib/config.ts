/**
 * App runtime mode.
 * Set NEXT_PUBLIC_DEMO_MODE=true in .env.local to show demo shortcuts/simulators.
 * Defaults to false (Production Mode).
 */
export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
