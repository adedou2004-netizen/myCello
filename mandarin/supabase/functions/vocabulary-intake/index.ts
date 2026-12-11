import { vocabularyIntake } from "./handler.mjs";

function defaultKey(group: string, name: string): string {
  const value = Deno.env.get(group);
  return (value ? JSON.parse(value).default : undefined) || Deno.env.get(name) || "";
}

const projectUrl = Deno.env.get("SUPABASE_URL");
const publishableKey = defaultKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const secretKey = defaultKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
if (!projectUrl || !publishableKey || !secretKey) throw new Error("Vocabulary intake configuration is incomplete.");

const appOrigin = Deno.env.get("MYCELLO_ACCOUNT_ORIGIN");
const pilotSubject = Deno.env.get("MYCELLO_VOCABULARY_PILOT_SUBJECT") || "";
if (pilotSubject && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(pilotSubject))
  throw new Error("Vocabulary pilot account configuration is invalid.");
if (appOrigin && (new URL(appOrigin).origin !== appOrigin || !appOrigin.startsWith("https://") ||
    new URL(appOrigin).hostname.endsWith(".github.io"))) throw new Error("Use a dedicated HTTPS myCello account origin.");

Deno.serve(vocabularyIntake({ projectUrl, publishableKey, secretKey,
  hostedOrigins: appOrigin ? [appOrigin] : [],
  pilotSubject,
  accountOrigin: appOrigin,
  enrollmentOrigin: Deno.env.get("MYCELLO_INVITATION_REDEMPTION_ENABLED") === "true" ? appOrigin : undefined,
  intakeEnabled: Deno.env.get("MYCELLO_VOCABULARY_INTAKE_ENABLED") === "true",
  receiptKey: Deno.env.get("MYCELLO_VOCABULARY_RECEIPT_KEY") || secretKey }));
