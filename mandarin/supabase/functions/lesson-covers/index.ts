import { lessonCovers } from "./handler.mjs";

const projectUrl = Deno.env.get("SUPABASE_URL");
const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
const secretKey = (keys ? JSON.parse(keys).default : undefined) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const publicKeys = [Deno.env.get("SUPABASE_ANON_KEY"), ...Object.values(JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}"))]
  .filter((key): key is string => typeof key === "string" && key.length > 0);
if (!projectUrl || !secretKey || !publicKeys.length) throw new Error("Lesson cover configuration is incomplete.");

Deno.serve(lessonCovers({
  projectUrl, secretKey, publicKeys,
  origins: [
    "https://adedou2004-netizen.github.io",
    "https://mylexigomandarin.mamielemonde.com",
    "https://mylexigomandarin.pages.dev",
  ],
}));
