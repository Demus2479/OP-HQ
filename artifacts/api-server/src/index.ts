import app from "./app";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function enforceClerkSignupRestriction() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    logger.warn("CLERK_SECRET_KEY not set — skipping sign-up restriction");
    return;
  }
  try {
    const res = await fetch(
      "https://api.clerk.com/v1/beta_features/instance_settings",
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          restricted_to_allowlist: true,
          progressive_sign_up: false,
        }),
      },
    );
    const data = (await res.json()) as Record<string, unknown>;
    if (res.ok) {
      logger.info(
        { restricted: data.restricted_to_allowlist },
        "Clerk: sign-up restricted to allowlist (invite-only)",
      );
    } else {
      logger.warn({ status: res.status, data }, "Clerk: failed to restrict sign-up");
    }
  } catch (err) {
    logger.warn({ err }, "Clerk: error calling instance settings API");
  }
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  enforceClerkSignupRestriction();
});
