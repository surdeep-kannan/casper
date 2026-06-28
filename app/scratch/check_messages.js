const { createClient } = require("@supabase/supabase-js");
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

const supabaseUrl = envVars.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = envVars.SUPABASE_SERVICE_KEY;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function test() {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .limit(1);

  if (error) {
    console.log("DB Error:", error.message);
  } else {
    console.log("Success! Messages table exists.");
  }
}

test();
