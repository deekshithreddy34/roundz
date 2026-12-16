/**
 * Checks the settings when the server starts, so a missing one is a clear message in the deploy log
 * instead of a confusing failure later. Values are never printed, only names.
 *
 * In production, settings the server can't work without stop it starting; the rest only warn,
 * so a missing optional setting never takes the site down.
 */
export function checkEnv(env: NodeJS.ProcessEnv = process.env): { problems: string[]; warnings: string[] } {
  const production = env.NODE_ENV === "production";
  const problems: string[] = [];
  const warnings: string[] = [];

  for (const name of ["DATABASE_URL", "REDIS_URL"]) if (!env[name]) problems.push(`${name} is not set`);
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    // 16 is the hard floor the code enforces; 32+ is what a random secret should be.
    (!env.JWT_SECRET || env.JWT_SECRET.length < 16 ? problems : warnings).push("JWT_SECRET should be a random value of 32+ characters");
  }
  if (!env.GOOGLE_CLIENT_ID && !env.GOOGLE_CLIENT_IDS) warnings.push("GOOGLE_CLIENT_ID is not set: Google sign-in won't work");
  if (!env.CLIENT_ORIGIN) warnings.push("CLIENT_ORIGIN is not set: the website can't call the API");
  if (!env.ADMIN_EMAILS) warnings.push("ADMIN_EMAILS is not set: nobody can open the admin screens");
  if (production && env.DEV_LOGIN === "true") warnings.push("DEV_LOGIN=true is ignored in production");
  if (production && env.STORAGE !== "s3") warnings.push("STORAGE is not s3: photos are kept on the server's own disk");

  return { problems: production ? problems : [], warnings: production ? warnings : [...problems, ...warnings] };
}

export function assertEnv() {
  const { problems, warnings } = checkEnv();
  for (const w of warnings) console.warn(`[settings] ${w}`);
  if (problems.length) {
    for (const p of problems) console.error(`[settings] ${p}`);
    throw new Error("The server can't start until these settings are fixed (see above).");
  }
}
