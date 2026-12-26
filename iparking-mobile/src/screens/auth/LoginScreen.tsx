import React, { useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from "react-native";
import { BrandLogo } from "../../components/BrandLogo";
import { authApi } from "../../api/auth";
import { RulesConfig } from "../../data/rulesConfig";
import { UserRole, UserSession } from "../../types/parking";

interface Props {
  onAuthenticated: (session: UserSession) => void;
}

type AuthMode = "login" | "register" | "verify" | "forgot";

export function LoginScreen({ onAuthenticated }: Props) {
  const [role, setRole] = useState<UserRole>("driver");
  const [mode, setMode] = useState<AuthMode>("login");
  const [accountName, setAccountName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function handleLogin() {
    if (!email.trim() || !password) {
      setFeedback("Informe e-mail e senha para entrar.");
      return;
    }
    setLoading(true);
    setFeedback("");
    const res = await authApi.login(email, password, role);
    setLoading(false);

    if (!res.ok) {
      if (res.needsVerification) {
        setMode("verify");
      }
      setFeedback(res.message);
      return;
    }

    // Strict role separation: block partner login if account is not a partner
    const returnedRole: UserRole = res.role || role;
    if (role === "partner" && (res.wrongRole || returnedRole !== "partner")) {
      Alert.alert(
        "Acesso nao autorizado",
        "Este e-mail e senha nao pertencem a uma conta de Estabelecimento. Deseja criar uma conta como Estabelecimento ou voltar para o login?",
        [
          {
            text: "Sair para o login",
            style: "cancel",
            onPress: () => {
              setPassword("");
              setMode("login");
            },
          },
          {
            text: "Criar conta Estabelecimento",
            onPress: () => {
              setRole("partner");
              setMode("register");
              setFeedback("Preencha os dados para cadastrar sua conta de Estabelecimento.");
            },
          },
        ]
      );
      return;
    }

    if (role === "driver" && returnedRole === "partner") {
      Alert.alert(
        "Conta de Estabelecimento",
        "Este e-mail pertence a uma conta de Estabelecimento. Troque para a aba Estabelecimento para entrar.",
        [
          { text: "Voltar", style: "cancel" },
          { text: "Ir para Estabelecimento", onPress: () => setRole("partner") },
        ]
      );
      return;
    }

    onAuthenticated({
      email: res.email || email.trim().toLowerCase(),
      accountName: res.accountName || (role === "partner" ? "Estabelecimento" : "Motorista"),
      role,
    });
  }

  async function handleRegister() {
    if (!accountName.trim() || !email.trim() || password.length < RulesConfig.MIN_PASSWORD_LENGTH) {
      setFeedback(`Preencha nome, e-mail e senha (min. ${RulesConfig.MIN_PASSWORD_LENGTH} caracteres).`);
      return;
    }
    setLoading(true);
    setFeedback("");
    const res = await authApi.register(accountName, email, password, role);
    setLoading(false);
    if (!res.ok) {
      setFeedback(res.message);
      return;
    }
    setMode("verify");
    setFeedback(
      res.devCode
        ? `Codigo de validacao enviado (teste: ${res.devCode}).`
        : "Codigo de validacao enviado para o seu e-mail."
    );
  }

  async function handleVerify() {
    setLoading(true);
    setFeedback("");
    const res = await authApi.verifyEmail(email, code);
    setLoading(false);
    if (!res.ok) {
      setFeedback(res.message);
      return;
    }
    onAuthenticated({
      email: res.email || email.trim().toLowerCase(),
      accountName: res.accountName || accountName || (role === "partner" ? "Estabelecimento" : "Motorista"),
      role,
    });
  }

  async function handleForgot() {
    setLoading(true);
    setFeedback("");
    const res = await authApi.forgotPassword(email);
    setLoading(false);
    if (!res.ok) {
      setFeedback(res.message);
      return;
    }
    setResetSent(true);
    setFeedback(
      res.devCode
        ? `Codigo enviado (teste: ${res.devCode}).`
        : "Codigo de recuperacao enviado para o seu e-mail."
    );
  }

  async function handleReset() {
    if (newPassword.length < RulesConfig.MIN_PASSWORD_LENGTH) {
      setFeedback(`A nova senha deve ter no minimo ${RulesConfig.MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    setLoading(true);
    setFeedback("");
    const res = await authApi.resetPassword(email, code, newPassword);
    setLoading(false);
    if (!res.ok) {
      setFeedback(res.message);
      return;
    }
    setResetSent(false);
    setCode("");
    setNewPassword("");
    setPassword("");
    setMode("login");
    setFeedback("Senha redefinida com sucesso. Faca login.");
  }

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.brandBox}>
          <BrandLogo size={64} showWordmark />
          <Text style={styles.subtitle}>Entre com sua conta para continuar</Text>
        </View>

        <View style={styles.roleSwitch}>
          <TouchableOpacity
            style={[styles.roleBtn, role === "driver" && styles.roleActive]}
            onPress={() => { setRole("driver"); setFeedback(""); }}
          >
            <Text style={[styles.roleTxt, role === "driver" && styles.roleActiveTxt]}>
              Motorista
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.roleBtn, role === "partner" && styles.roleActive]}
            onPress={() => { setRole("partner"); setFeedback(""); }}
          >
            <Text style={[styles.roleTxt, role === "partner" && styles.roleActiveTxt]}>
              Estabelecimento
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {mode === "login"
              ? `Login ${role === "partner" ? "Estabelecimento" : "Motorista"}`
              : mode === "register"
              ? `Criar conta ${role === "partner" ? "Estabelecimento" : "Motorista"}`
              : mode === "verify"
              ? "Validar e-mail"
              : "Recuperar senha"}
          </Text>

          {mode === "login" && (
            <>
              <TextInput
                style={styles.input}
                placeholder="E-mail"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
              <TextInput
                style={styles.input}
                placeholder="Senha"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleLogin} disabled={loading}>
                <Text style={styles.primaryTxt}>{loading ? "Entrando..." : "Entrar"}</Text>
              </TouchableOpacity>
              <View style={styles.row}>
                <TouchableOpacity onPress={() => { setFeedback(""); setMode("register"); }}>
                  <Text style={styles.link}>Criar conta</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setFeedback(""); setResetSent(false); setMode("forgot"); }}>
                  <Text style={styles.link}>Esqueceu a senha?</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {mode === "register" && (
            <>
              <TextInput
                style={styles.input}
                placeholder={role === "partner" ? "Nome do estabelecimento" : "Seu nome completo"}
                value={accountName}
                onChangeText={setAccountName}
              />
              <TextInput
                style={styles.input}
                placeholder="E-mail"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
              <TextInput
                style={styles.input}
                placeholder={`Senha (min. ${RulesConfig.MIN_PASSWORD_LENGTH} caracteres)`}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleRegister} disabled={loading}>
                <Text style={styles.primaryTxt}>
                  {loading ? "Cadastrando..." : "Criar conta"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setFeedback(""); setMode("login"); }}>
                <Text style={styles.link}>Voltar ao login</Text>
              </TouchableOpacity>
            </>
          )}

          {mode === "verify" && (
            <>
              <Text style={styles.hint}>Enviamos um codigo para {email}</Text>
              <TextInput
                style={styles.input}
                placeholder="Codigo de 6 digitos"
                keyboardType="number-pad"
                value={code}
                onChangeText={setCode}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleVerify} disabled={loading}>
                <Text style={styles.primaryTxt}>{loading ? "Validando..." : "Confirmar"}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setMode("login")}>
                <Text style={styles.link}>Voltar ao login</Text>
              </TouchableOpacity>
            </>
          )}

          {mode === "forgot" && (
            <>
              <TextInput
                style={styles.input}
                placeholder="E-mail cadastrado"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
              {!resetSent ? (
                <TouchableOpacity style={styles.primaryBtn} onPress={handleForgot} disabled={loading}>
                  <Text style={styles.primaryTxt}>
                    {loading ? "Enviando..." : "Enviar codigo"}
                  </Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TextInput
                    style={styles.input}
                    placeholder="Codigo recebido"
                    keyboardType="number-pad"
                    value={code}
                    onChangeText={setCode}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Nova senha"
                    secureTextEntry
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleReset} disabled={loading}>
                    <Text style={styles.primaryTxt}>
                      {loading ? "Salvando..." : "Redefinir senha"}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity onPress={() => { setResetSent(false); setMode("login"); }}>
                <Text style={styles.link}>Voltar ao login</Text>
              </TouchableOpacity>
            </>
          )}

          {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F4F7FB" },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 20, gap: 18 },
  brandBox: { alignItems: "center", gap: 8 },
  subtitle: { fontSize: 14, color: "#64748B", fontWeight: "600" },
  roleSwitch: {
    flexDirection: "row",
    backgroundColor: "#E2E8F0",
    padding: 4,
    borderRadius: 14,
  },
  roleBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: "center" },
  roleActive: { backgroundColor: "#0B1120" },
  roleTxt: { fontSize: 13, fontWeight: "800", color: "#334155" },
  roleActiveTxt: { color: "#FFFFFF" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cardTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
  hint: { fontSize: 13, color: "#475569" },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#0F172A",
  },
  primaryBtn: {
    backgroundColor: "#0066FF",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  row: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  link: { color: "#0066FF", fontWeight: "700", fontSize: 13 },
  feedback: { color: "#B91C1C", fontSize: 12, fontWeight: "700", textAlign: "center" },
});
