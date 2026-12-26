import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ParkingLot, PriceModel, Reservation, UserSession } from "../../types/parking";
import { RulesConfig } from "../../data/rulesConfig";
import { StarRating } from "../../components/StarRating";
import { parseScannedPassCode } from "../../components/QrCodeCard";
import { lookupCep } from "../../api/client";

interface Props {
  session: UserSession;
  lots: ParkingLot[];
  activeReservation: Reservation | null;
  syncStatus: string;
  onRefreshLots: () => void;
  onAdjustSpots: (lotId: string, delta: number) => void;
  onTogglePause: (lotId: string) => void;
  onCreateLot: (lot: ParkingLot) => Promise<void> | void;
  onUpdateLot: (lot: ParkingLot) => Promise<void> | void;
  onDeleteLot: (lotId: string) => Promise<void> | void;
  onConfirmGateCode: (code: string) => string;
  onLogout: () => void;
}

type PartnerTab = "panel" | "register" | "gate" | "profile";

export function PartnerScreen({
  session,
  lots,
  activeReservation,
  syncStatus,
  onRefreshLots,
  onAdjustSpots,
  onTogglePause,
  onCreateLot,
  onUpdateLot,
  onDeleteLot,
  onConfirmGateCode,
  onLogout,
}: Props) {
  const [tab, setTab] = useState<PartnerTab>("panel");
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);

  // Full address + pricing form (CEP first, matching /workspace)
  const [name, setName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [cep, setCep] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [stateUf, setStateUf] = useState("");
  const [covered, setCovered] = useState(true);
  const [priceModel, setPriceModel] = useState<PriceModel>("hybrid");
  const [spots, setSpots] = useState("40");
  const [basePrice, setBasePrice] = useState("15");
  const [extraHour, setExtraHour] = useState("6");

  const [editingLot, setEditingLot] = useState<ParkingLot | null>(null);
  const [gateCode, setGateCode] = useState("");
  const [gateMessage, setGateMessage] = useState("");

  const totalRevenue = lots.reduce((acc, l) => acc + l.revenue, 0);
  const takeRate = totalRevenue * (RulesConfig.DEFAULT_TAKE_RATE_PCT / 100);
  const netRevenue = totalRevenue - takeRate;

  async function handleCepChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    setCep(digits);
    if (digits.length === 8) {
      setCepLoading(true);
      const via = await lookupCep(digits);
      setCepLoading(false);
      if (via) {
        setStreet(via.logradouro || "");
        setNeighborhood(via.bairro || "");
        setCity(via.localidade || "");
        setStateUf((via.uf || "").toUpperCase());
      }
    }
  }

  async function handleSaveLot() {
    if (
      !name.trim() ||
      cep.length !== RulesConfig.CEP_DIGITS_LENGTH ||
      !street.trim() ||
      !number.trim() ||
      !neighborhood.trim() ||
      !city.trim() ||
      stateUf.trim().length !== 2
    ) {
      Alert.alert(
        "Campos obrigatorios",
        "Preencha Nome, CEP (8 digitos), Logradouro, Numero, Bairro, Cidade e UF. Complemento e opcional."
      );
      return;
    }

    const totalSpots = Math.max(1, Number(spots) || 40);
    const compPart = complement.trim() ? ` (${complement.trim()})` : "";
    const fullAddress = `${street.trim()}, ${number.trim()}${compPart} • ${neighborhood.trim()}, ${city.trim()} - ${stateUf.trim().toUpperCase()} • CEP ${cep}`;

    await onCreateLot({
      id: `lot-${Date.now()}`,
      name: name.trim(),
      cnpj: cnpj.trim(),
      address: fullAddress,
      cep,
      street: street.trim(),
      number: number.trim(),
      complement: complement.trim(),
      neighborhood: neighborhood.trim(),
      city: city.trim(),
      stateUf: stateUf.trim().toUpperCase(),
      spots: Math.max(1, Math.floor(totalSpots * 0.3)),
      totalSpots,
      quotaPct: 25,
      covered,
      priceModel,
      basePrice: Math.max(0, Number(basePrice) || 15),
      extraHour: Math.max(0, Number(extraHour) || 6),
      paused: false,
      revenue: 0,
      rating: 0,
      ratingCount: 0,
      lat: -23.3045,
      lng: -51.1696,
      accountEmail: session.email,
      accountName: session.accountName,
    });

    setName("");
    setCnpj("");
    setCep("");
    setStreet("");
    setNumber("");
    setComplement("");
    setNeighborhood("");
    setCity("");
    setStateUf("");
    setTab("panel");
  }

  async function openQrScanner() {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        Alert.alert("Permissao de camera", "Autorize a camera para escanear o QR Code ou digite manualmente.");
        return;
      }
    }
    setScannerOpen(true);
  }

  function handleValidateGate(rawCode: string) {
    const clean = parseScannedPassCode(rawCode);
    setGateCode(clean);
    const msg = onConfirmGateCode(clean);
    setGateMessage(msg);
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.syncBar}>
          <Text style={styles.syncTxt}>Supabase: {syncStatus || "Sincronizado"}</Text>
          <TouchableOpacity onPress={onRefreshLots}>
            <Text style={styles.refreshTxt}>Atualizar</Text>
          </TouchableOpacity>
        </View>

        {tab === "panel" && (
          <>
            <Text style={styles.sectionTitle}>Meus estacionamentos (toque para editar)</Text>
            {lots.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.sub}>Nenhum bolsao cadastrado ainda.</Text>
              </View>
            ) : (
              lots.map((lot) => (
                <TouchableOpacity key={lot.id} style={styles.card} onPress={() => setEditingLot({ ...lot })}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.lotName}>{lot.name}</Text>
                    <Text style={[styles.badge, lot.paused ? styles.paused : styles.active]}>
                      {lot.paused ? "Pausado" : "Ativo"}
                    </Text>
                  </View>
                  <StarRating value={lot.rating} count={lot.ratingCount} size={14} />
                  <Text style={styles.sub}>{lot.address}</Text>
                  <Text style={styles.sub}>
                    {lot.spots}/{lot.totalSpots} vagas • {lot.covered ? "Coberto" : "Descoberto"} •{" "}
                    {lot.priceModel === "fixed" ? `Fixo R$ ${lot.basePrice}` : `Por hora R$ ${lot.basePrice}/h`}
                  </Text>
                  <View style={styles.actions}>
                    <TouchableOpacity style={styles.smallBtn} onPress={() => onAdjustSpots(lot.id, -1)}>
                      <Text style={styles.smallTxt}>-1</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.smallBtn} onPress={() => onAdjustSpots(lot.id, 1)}>
                      <Text style={styles.smallTxt}>+1</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.warnBtn} onPress={() => onTogglePause(lot.id)}>
                      <Text style={styles.warnTxt}>{lot.paused ? "Reativar" : "Pausar"}</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </>
        )}

        {tab === "register" && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Novo Bolsao / Estabelecimento</Text>
            <TextInput style={styles.input} placeholder="Nome do bolsao *" value={name} onChangeText={setName} />
            <TextInput style={styles.input} placeholder="CNPJ" value={cnpj} onChangeText={setCnpj} />
            <View style={styles.rowGap}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="CEP (8 digitos) *"
                keyboardType="number-pad"
                maxLength={8}
                value={cep}
                onChangeText={handleCepChange}
              />
              {cepLoading && <ActivityIndicator color="#0066FF" />}
            </View>
            <TextInput style={styles.input} placeholder="Logradouro / Rua *" value={street} onChangeText={setStreet} />
            <View style={styles.rowGap}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Numero *" keyboardType="number-pad" value={number} onChangeText={setNumber} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Complemento (opcional)" value={complement} onChangeText={setComplement} />
            </View>
            <TextInput style={styles.input} placeholder="Bairro *" value={neighborhood} onChangeText={setNeighborhood} />
            <View style={styles.rowGap}>
              <TextInput style={[styles.input, { flex: 2 }]} placeholder="Cidade *" value={city} onChangeText={setCity} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="UF *" maxLength={2} autoCapitalize="characters" value={stateUf} onChangeText={setStateUf} />
            </View>

            <View style={styles.rowGap}>
              <TouchableOpacity style={[styles.choiceBtn, covered && styles.choiceActive]} onPress={() => setCovered(true)}>
                <Text style={[styles.choiceTxt, covered && styles.choiceActiveTxt]}>Coberto</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.choiceBtn, !covered && styles.choiceActive]} onPress={() => setCovered(false)}>
                <Text style={[styles.choiceTxt, !covered && styles.choiceActiveTxt]}>Descoberto</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.rowGap}>
              <TouchableOpacity style={[styles.choiceBtn, priceModel !== "fixed" && styles.choiceActive]} onPress={() => setPriceModel("hybrid")}>
                <Text style={[styles.choiceTxt, priceModel !== "fixed" && styles.choiceActiveTxt]}>Por hora</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.choiceBtn, priceModel === "fixed" && styles.choiceActive]} onPress={() => setPriceModel("fixed")}>
                <Text style={[styles.choiceTxt, priceModel === "fixed" && styles.choiceActiveTxt]}>Preco fixo</Text>
              </TouchableOpacity>
            </View>

            <TextInput style={styles.input} placeholder="Capacidade total" keyboardType="number-pad" value={spots} onChangeText={setSpots} />
            <TextInput style={styles.input} placeholder="Preco base (R$)" keyboardType="number-pad" value={basePrice} onChangeText={setBasePrice} />
            {priceModel !== "fixed" && (
              <TextInput style={styles.input} placeholder="Hora adicional (R$)" keyboardType="number-pad" value={extraHour} onChangeText={setExtraHour} />
            )}

            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveLot}>
              <Text style={styles.primaryTxt}>Salvar e sincronizar no Supabase</Text>
            </TouchableOpacity>
          </View>
        )}

        {tab === "gate" && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Check-in / Check-out na Guarita</Text>
            <TouchableOpacity style={styles.qrBtn} onPress={openQrScanner}>
              <Text style={styles.qrTxt}>Escanear QR Code</Text>
            </TouchableOpacity>
            {activeReservation && (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => handleValidateGate(activeReservation.code)}
              >
                <Text style={styles.secondaryTxt}>
                  Validar passe ativo ({activeReservation.code} —{" "}
                  {activeReservation.status === "checked_in" ? "Check-out" : "Check-in"})
                </Text>
              </TouchableOpacity>
            )}
            <Text style={styles.sub}>Ou digite / cole o codigo do passe:</Text>
            <TextInput
              style={styles.input}
              placeholder="Codigo do passe (ex: AB12CD)"
              autoCapitalize="characters"
              value={gateCode}
              onChangeText={setGateCode}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={() => handleValidateGate(gateCode)}>
              <Text style={styles.primaryTxt}>Validar Check-in / Check-out</Text>
            </TouchableOpacity>
            {gateMessage ? <Text style={styles.info}>{gateMessage}</Text> : null}
          </View>
        )}

        {tab === "profile" && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Perfil & Financeiro</Text>
            <Text style={styles.lotName}>{session.accountName}</Text>
            <Text style={styles.sub}>{session.email}</Text>
            <View style={styles.rowBetween}><Text>Bruto</Text><Text style={styles.bold}>R$ {totalRevenue.toFixed(2)}</Text></View>
            <View style={styles.rowBetween}><Text>Taxa ({RulesConfig.DEFAULT_TAKE_RATE_PCT}%)</Text><Text style={styles.bold}>- R$ {takeRate.toFixed(2)}</Text></View>
            <View style={styles.rowBetween}><Text>Liquido</Text><Text style={styles.bold}>R$ {netRevenue.toFixed(2)}</Text></View>
            <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
              <Text style={styles.logoutTxt}>Sair da conta</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <View style={styles.tabBar}>
        {(
          [
            ["panel", "Painel"],
            ["register", "Cadastro"],
            ["gate", "Guarita"],
            ["profile", "Perfil"],
          ] as const
        ).map(([k, lbl]) => (
          <TouchableOpacity key={k} style={styles.tabItem} onPress={() => setTab(k)}>
            <Text style={[styles.tabTxt, tab === k && styles.tabTxtActive]}>{lbl}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Modal visible={Boolean(editingLot)} transparent animationType="slide" onRequestClose={() => setEditingLot(null)}>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            {editingLot && (
              <>
                <Text style={styles.sectionTitle}>Dados e Edicao do Estabelecimento</Text>
                <TextInput style={styles.input} value={editingLot.name} placeholder="Nome" onChangeText={(v) => setEditingLot({ ...editingLot, name: v })} />
                <TextInput style={styles.input} value={editingLot.cep || ""} placeholder="CEP" keyboardType="number-pad" onChangeText={(v) => setEditingLot({ ...editingLot, cep: v })} />
                <TextInput style={styles.input} value={editingLot.address} placeholder="Endereco completo" onChangeText={(v) => setEditingLot({ ...editingLot, address: v })} />
                <TextInput style={styles.input} value={editingLot.openingHours || ""} placeholder="Horario de funcionamento" onChangeText={(v) => setEditingLot({ ...editingLot, openingHours: v })} />
                <View style={styles.rowGap}>
                  <TouchableOpacity style={[styles.choiceBtn, editingLot.covered && styles.choiceActive]} onPress={() => setEditingLot({ ...editingLot, covered: true })}>
                    <Text style={[styles.choiceTxt, editingLot.covered && styles.choiceActiveTxt]}>Coberto</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.choiceBtn, !editingLot.covered && styles.choiceActive]} onPress={() => setEditingLot({ ...editingLot, covered: false })}>
                    <Text style={[styles.choiceTxt, !editingLot.covered && styles.choiceActiveTxt]}>Descoberto</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.rowGap}>
                  <TouchableOpacity style={[styles.choiceBtn, editingLot.priceModel !== "fixed" && styles.choiceActive]} onPress={() => setEditingLot({ ...editingLot, priceModel: "hybrid" })}>
                    <Text style={[styles.choiceTxt, editingLot.priceModel !== "fixed" && styles.choiceActiveTxt]}>Por hora</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.choiceBtn, editingLot.priceModel === "fixed" && styles.choiceActive]} onPress={() => setEditingLot({ ...editingLot, priceModel: "fixed" })}>
                    <Text style={[styles.choiceTxt, editingLot.priceModel === "fixed" && styles.choiceActiveTxt]}>Preco fixo</Text>
                  </TouchableOpacity>
                </View>
                <TextInput style={styles.input} keyboardType="number-pad" value={String(editingLot.basePrice)} placeholder="Preco base" onChangeText={(v) => setEditingLot({ ...editingLot, basePrice: Number(v) || 0 })} />
                <TextInput style={styles.input} keyboardType="number-pad" value={String(editingLot.extraHour)} placeholder="Hora adicional" onChangeText={(v) => setEditingLot({ ...editingLot, extraHour: Number(v) || 0 })} />
                <TextInput style={styles.input} keyboardType="number-pad" value={String(editingLot.totalSpots)} placeholder="Capacidade total" onChangeText={(v) => setEditingLot({ ...editingLot, totalSpots: Math.max(1, Number(v) || 1) })} />

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={async () => {
                    await onUpdateLot(editingLot);
                    setEditingLot(null);
                  }}
                >
                  <Text style={styles.primaryTxt}>Salvar alteracoes</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.delBtnFull}
                  onPress={() => {
                    const target = editingLot;
                    setEditingLot(null);
                    Alert.alert("Remover estacionamento?", `Excluir "${target.name}" e todos os dados?`, [
                      { text: "Cancelar", style: "cancel" },
                      { text: "Remover", style: "destructive", onPress: () => onDeleteLot(target.id) },
                    ]);
                  }}
                >
                  <Text style={styles.delTxt}>Remover estabelecimento</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.closeBtn} onPress={() => setEditingLot(null)}>
                  <Text style={styles.sub}>Fechar</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={scannerOpen} animationType="slide" onRequestClose={() => setScannerOpen(false)}>
        <View style={styles.scannerWrap}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => {
              setScannerOpen(false);
              handleValidateGate(data);
            }}
          />
          <TouchableOpacity style={styles.scannerClose} onPress={() => setScannerOpen(false)}>
            <Text style={styles.primaryTxt}>Fechar camera</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F4F7FB" },
  scroll: { padding: 16, gap: 12 },
  syncBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#EFF6FF", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  syncTxt: { fontSize: 12, fontWeight: "700", color: "#1E40AF" },
  refreshTxt: { fontSize: 12, fontWeight: "900", color: "#0066FF" },
  sectionTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: "#E2E8F0" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowGap: { flexDirection: "row", gap: 8, alignItems: "center" },
  choiceBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: "#CBD5E1", alignItems: "center" },
  choiceActive: { backgroundColor: "#0B1120", borderColor: "#0B1120" },
  choiceTxt: { fontSize: 12, fontWeight: "800", color: "#334155" },
  choiceActiveTxt: { color: "#FFFFFF" },
  lotName: { fontWeight: "900", fontSize: 15, color: "#0F172A" },
  sub: { fontSize: 12, color: "#64748B" },
  badge: { fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  active: { backgroundColor: "#DCFCE7", color: "#166534" },
  paused: { backgroundColor: "#FEF3C7", color: "#92400E" },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  smallBtn: { backgroundColor: "#F1F5F9", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  smallTxt: { fontWeight: "800", fontSize: 12 },
  warnBtn: { backgroundColor: "#FEF3C7", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  warnTxt: { color: "#92400E", fontWeight: "800", fontSize: 12 },
  delBtnFull: { backgroundColor: "#FEE2E2", paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  delTxt: { color: "#991B1B", fontWeight: "800", fontSize: 13 },
  input: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: "#0F172A" },
  primaryBtn: { backgroundColor: "#0066FF", paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  primaryTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  secondaryBtn: { backgroundColor: "#DCFCE7", paddingVertical: 11, borderRadius: 10, alignItems: "center" },
  secondaryTxt: { color: "#166534", fontWeight: "900", fontSize: 12 },
  qrBtn: { backgroundColor: "#0B1120", paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  qrTxt: { color: "#00C853", fontWeight: "900", fontSize: 14 },
  info: { color: "#1D4ED8", fontWeight: "700", fontSize: 12 },
  bold: { fontWeight: "900" },
  logoutBtn: { marginTop: 8, backgroundColor: "#FEE2E2", paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  logoutTxt: { color: "#991B1B", fontWeight: "800", fontSize: 13 },
  tabBar: { flexDirection: "row", backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E2E8F0", paddingVertical: 10 },
  tabItem: { flex: 1, alignItems: "center" },
  tabTxt: { fontSize: 12, fontWeight: "700", color: "#64748B" },
  tabTxtActive: { color: "#0066FF", fontWeight: "900" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(11,17,32,0.7)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 10 },
  scannerWrap: { flex: 1, justifyContent: "flex-end", padding: 24, backgroundColor: "#000" },
  scannerClose: { backgroundColor: "#0066FF", paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  closeBtn: { alignItems: "center", paddingVertical: 8 },
});
