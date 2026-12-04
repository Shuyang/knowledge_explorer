/**
 * Reads an app setting from the environment: `UNFOLD_<name>`, falling back to
 * the pre-rename `KE_<name>` so existing setups keep working.
 */
export const env = (name: string): string | undefined => process.env[`UNFOLD_${name}`] ?? process.env[`KE_${name}`];
