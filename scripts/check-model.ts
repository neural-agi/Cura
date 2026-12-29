import { loadEnvConfig } from "@next/env";
import { modelProvider, requestModel } from "../src/server/model";

async function main() {
  loadEnvConfig(process.cwd());
  const provider = modelProvider();
  if (!provider) throw new Error("Missing model configuration");
  const result = await requestModel(provider, "What are the clinic consultation fees?", undefined);
  if (result.name !== "clinic_information" || result.args.topic !== "fees") throw new Error("Unexpected tool response");
  console.log("The configured live model returned the fees tool.");
}
main().catch(() => {
  console.error("Live model verification failed. Check provider credentials, connectivity and structured tool support.");
  process.exitCode = 1;
});
