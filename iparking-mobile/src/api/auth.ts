import { RulesConfig } from "../data/rulesConfig";
import { UserRole } from "../types/parking";

export interface AuthApiResult {
  ok: boolean;
  message: string;
  role?: UserRole;
  email?: string;
  accountName?: string;
  devCode?: string;
  needsVerification?: boolean;
  wrongRole?: boolean;
}

export async function requestAuth(
  payload: Record<string, unknown>,
  baseUrl: string = RulesConfig.DEFAULT_API_BASE_URL
): Promise<AuthApiResult> {
  try {
    const res = await fetch(`${baseUrl}/api/workspace-auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    const ok = res.ok && (data.ok ?? true);
    const returnedRole: UserRole | undefined =
      data.role === "driver" || data.role === "partner" ? data.role : undefined;

    return {
      ok,
      message:
        data.error ||
        data.message ||
        (ok ? "Operacao concluida." : `Erro HTTP ${res.status}`),
      role: returnedRole,
      email: data.email || undefined,
      accountName: data.accountName || undefined,
      devCode: data.devCode || undefined,
      needsVerification: Boolean(data.needsVerification),
      wrongRole: Boolean(data.wrongRole),
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || "Falha de conexao com o servidor.",
    };
  }
}

export const authApi = {
  login: (email: string, password: string, expectedRole: UserRole) =>
    requestAuth({
      action: "login",
      email: email.trim().toLowerCase(),
      password,
      expected_role: expectedRole,
    }),
  register: (
    accountName: string,
    email: string,
    password: string,
    role: UserRole
  ) =>
    requestAuth({
      action: "register",
      account_name: accountName.trim(),
      email: email.trim().toLowerCase(),
      password,
      role,
    }),
  verifyEmail: (email: string, code: string) =>
    requestAuth({
      action: "verify-email",
      email: email.trim().toLowerCase(),
      code: code.trim(),
    }),
  forgotPassword: (email: string) =>
    requestAuth({
      action: "forgot-password",
      email: email.trim().toLowerCase(),
    }),
  resetPassword: (email: string, code: string, newPassword: string) =>
    requestAuth({
      action: "reset-password",
      email: email.trim().toLowerCase(),
      code: code.trim(),
      new_password: newPassword,
    }),
};
