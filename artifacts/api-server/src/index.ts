import app from "./app";
import { logger } from "./lib/logger";
import { ensureCatalog } from "./lib/assetBridge";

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

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Probe D1 + ensure catalog schema in the background — never blocks boot.
  ensureCatalog(logger).catch((e) => {
    logger.error({ err: e }, "ensureCatalog threw unexpectedly");
  });
});
