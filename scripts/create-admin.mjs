/**
 * Creates (or resets) an admin login and gives it an organization.
 *
 * Usage (run from the project folder):
 *   npm run admin:create -- <email> <password> ["Organization name"]
 *
 * What it does:
 * 1. Uses the SERVER-ONLY secret key to create the user with the e-mail already
 *    confirmed (so no confirmation e-mail is needed). If the user exists, it
 *    resets the password instead.
 * 2. Logs in as that user with the normal publishable key and calls the
 *    create_organization database function, the same one the onboarding page
 *    uses. The user becomes the organization's Owner (highest admin role).
 *
 * Credentials are passed on the command line, never stored in this file, so
 * they are not committed to GitHub. Settings are read from .env.local.
 */
import { createClient } from "@supabase/supabase-js";

const [email, password, orgName = "My Company"] = process.argv.slice(2);
if (!email || !password) {
  console.error('Usage: npm run admin:create -- <email> <password> ["Organization name"]');
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishableKey || !secretKey) {
  console.error("Missing Supabase settings in .env.local (URL, publishable key and secret key).");
  process.exit(1);
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

// --- Step 1: create the user, or reset the password if it already exists ---
const admin = createClient(url, secretKey, noSession);
const { error: createError } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: "Administrator" },
});

if (createError) {
  if (createError.code !== "email_exists") throw createError;
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const existing = list.users.find((u) => u.email === email.toLowerCase());
  if (!existing) throw createError;
  const { error: updateError } = await admin.auth.admin.updateUserById(existing.id, {
    password,
    email_confirm: true,
  });
  if (updateError) throw updateError;
  console.log(`User ${email} already existed: password reset and e-mail confirmed.`);
} else {
  console.log(`Created user ${email} (e-mail confirmed).`);
}

// --- Step 2: log in as the user and make sure they own an organization ---
const userClient = createClient(url, publishableKey, noSession);
const { error: loginError } = await userClient.auth.signInWithPassword({ email, password });
if (loginError) throw loginError;

// RLS only returns this user's own memberships.
const { data: memberships, error: memberError } = await userClient
  .from("organization_members")
  .select("role, organizations(name)");
if (memberError) throw memberError;

if (memberships.length > 0) {
  for (const m of memberships) console.log(`Already a member of "${m.organizations?.name}" as ${m.role}.`);
} else {
  const { error: orgError } = await userClient.rpc("create_organization", { p_name: orgName });
  if (orgError) throw orgError;
  console.log(`Created organization "${orgName}" with ${email} as Owner.`);
}

console.log("Done. You can now log in at /login.");
