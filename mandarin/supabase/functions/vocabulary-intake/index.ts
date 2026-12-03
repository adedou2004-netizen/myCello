import { vocabularyIntake } from "./handler.mjs";

function defaultKey(group: string, name: string): string {
  const value = Deno.env.get(group);
  return (value ? JSON.parse(value).default : undefined) || Deno.env.get(name) || "";
}

const projectUrl = Deno.env.get("SUPABASE_URL");
const publishableKey = defaultKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const secretKey = defaultKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
if (!projectUrl || !publishableKey || !secretKey) throw new Error("Vocabulary intake configuration is incomplete.");

Deno.serve(vocabularyIntake({ projectUrl, publishableKey, secretKey,
  receiptKey: Deno.env.get("MYCELLO_VOCABULARY_RECEIPT_KEY") || secretKey }));
