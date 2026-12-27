import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getAdminEmails } from "@/lib/env";
import {
  parseAdminUsernamesEnv,
  parseAdminUsernamesJson,
  resolveAdminIdentifier,
} from "@/lib/domain/admin-auth";

export interface AdminAccountProfile {
  email: string;
  username: string;
}

export async function getAdminUsernameMap(): Promise<Record<string, string>> {
  const adminEmails = getAdminEmails();
  const envMap = parseAdminUsernamesEnv(process.env.ADMIN_USERNAMES, adminEmails);

  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "admin_usernames")
      .maybeSingle();

    if (error || data?.value === undefined || data?.value === null) {
      return envMap;
    }

    return parseAdminUsernamesJson(String(data.value), adminEmails);
  } catch {
    return envMap;
  }
}

export async function resolveAdminEmailForLogin(
  identifier: string
): Promise<string | null> {
  const adminEmails = getAdminEmails();
  if (adminEmails.length === 0) return null;
  const usernameMap = await getAdminUsernameMap();
  return resolveAdminIdentifier(identifier, adminEmails, usernameMap);
}

export async function getAdminAccountProfiles(): Promise<AdminAccountProfile[]> {
  const adminEmails = getAdminEmails();
  const usernameMap = await getAdminUsernameMap();

  const usernameByEmail = new Map<string, string>();
  for (const [uname, email] of Object.entries(usernameMap)) {
    usernameByEmail.set(email, uname);
  }

  return adminEmails.map((email) => ({
    email,
    username: usernameByEmail.get(email) ?? "",
  }));
}
