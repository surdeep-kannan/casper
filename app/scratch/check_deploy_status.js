const { CasperClient } = require("casper-js-sdk");
const fs = require("fs");
const path = require("path");

// Simple parser for .env.local
const envFile = fs.readFileSync(path.join(__dirname, "../.env.local"), "utf-8");
const envVars = {};
envFile.split("\n").forEach(line => {
  const parts = line.split("=");
  if (parts.length >= 2) {
    envVars[parts[0].trim()] = parts.slice(1).join("=").trim();
  }
});

const nodeUrl = envVars.NEXT_PUBLIC_CASPER_NODE_URL || "https://node.testnet.casper.network/rpc";
const client = new CasperClient(nodeUrl);

async function check() {
  const hash = "91158b1afc72925d5902a004fe4dfafc01616fca38379c6d5952f4c935ee522ca6"; // Using the hash from active page URL prefix
  try {
    const [deploy, result] = await client.getDeploy(hash);
    console.log("Deploy info:");
    console.log("Header info:", JSON.stringify(deploy.header, null, 2));
    console.log("Execution results:", JSON.stringify(result.execution_results, null, 2));
  } catch (err) {
    console.error("Error fetching deploy:", err.message);
  }
}

check();
