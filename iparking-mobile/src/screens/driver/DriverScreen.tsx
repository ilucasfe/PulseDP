import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  TextInput,
  StyleSheet,
} from "react-native";
import { ParkingLot, Reservation, UserSession } from "../../types/parking";
import { StarRating } from "../../components/StarRating";
import { QrCodeCard } from "../../components/QrCodeCard";
import { InAppRouteModal } from "../../components/InAppRouteModal";

interface Props {
  session: UserSession;
  lots: ParkingLot[];
  activeReservation: Reservation | null;
  pendingReservations: Reservation[];
  history: Reservation[];
  pendingReviewReservation: Reservation | null;
  userLocation: { lat: number; lng: number } | null;
  onUpdateProfile: (patch: Partial<UserSession>) => void;
  onReserve: (lot: ParkingLot, mode: "immediate" | "scheduled", scheduledFor?: string) => void;
  onStartRoute: (reservation: Reservation) => void;
  onSubmitReview: (reservationId: string, lotId: string, stars: number, suggestion: string) => void;
  onDismissReview: () => void;
  onLogout: () => void;
}

type DriverTab = "explore" | "active" | "history" | "profile";

function formatElapsed(sec: number) {
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function calcCharge(res: Reservation, elapsedSec: number) {
  if (res.priceModel === "fixed") return res.basePrice;
  const hours = Math.max(1, Math.ceil(elapsedSec / 3600));
  if (hours <= 1) return res.basePrice;
  return res.basePrice + (hours - 1) * (res.extraHour || res.basePrice);
}

export function DriverScreen({
  session,
  lots,
  activeReservation,
  pendingReservations,
  history,
  pendingReviewReservation,
  userLocation,
  onUpdateProfile,
  onReserve,
  onStartRoute,
  onSubmitReview,
  onDismissReview,
  onLogout,
}: Props) {
  const [tab, setTab] = useState<DriverTab>("explore");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLot, setSelectedLot] = useState<ParkingLot | null>(null);
  const [scheduleDate, setScheduleDate] = useState("Hoje 18:00");
  const [elapsed, setElapsed] = useState(0);
  const [filter, setFilter] = useState<"all" | "covered" | "fixed" | "available">("all");
  const [routeOpen, setRouteOpen] = useState(false);
  const [mapPreviewOpen, setMapPreviewOpen] = useState(false);

  const [reviewStars, setReviewStars] = useState(5);
  const [reviewSuggestion, setReviewSuggestion] = useState("");

  const [nameInput, setNameInput] = useState(session.accountName);
  const [phoneInput, setPhoneInput] = useState(session.phone || "");
  const [plateInput, setPlateInput] = useState(session.vehiclePlate || "");
  const [modelInput, setModelInput] = useState(session.vehicleModel || "");
  const [profileSavedMsg, setProfileSavedMsg] = useState("");

  useEffect(() => {
    if (pendingReviewReservation) {
      setReviewStars(5);
      setReviewSuggestion("");
    }
  }, [pendingReviewReservation?.id]);

  useEffect(() => {
    if (
      !activeReservation ||
      activeReservation.status !== "checked_in" ||
      !activeReservation.checkedInAt
    ) {
      setElapsed(0);
      return;
    }
    const tick = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - activeReservation.checkedInAt!) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeReservation]);

  const visibleLots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lots.filter((l) => {
      if (l.paused) return false;
      if (filter === "covered" && !l.covered) return false;
      if (filter === "fixed" && l.priceModel !== "fixed") return false;
      if (filter === "available" && l.spots <= 0) return false;
      if (q) {
        const hay = `${l.name} ${l.address} ${l.city || ""} ${l.neighborhood || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [lots, filter, searchQuery]);

  function handleReserveNow(lot: ParkingLot) {
    if (activeReservation) {
      Alert.alert(
        "Reserva em andamento",
        "Voce so pode ter uma reserva ativa por vez. Conclua a reserva atual antes de fazer outra.",
        [{ text: "Ver reserva", onPress: () => { setSelectedLot(null); setTab("active"); } }]
      );
      return;
    }
    onReserve(lot, "immediate");
    setSelectedLot(null);
    setTab("active");
    setRouteOpen(true);
  }

  function handleSchedule(lot: ParkingLot) {
    onReserve(lot, "scheduled", scheduleDate.trim() || "Hoje 18:00");
    setSelectedLot(null);
    setTab("active");
  }

  const currentCharge = activeReservation ? calcCharge(activeReservation, elapsed) : 0;
  const isCheckedIn = activeReservation?.status === "checked_in";
  const reservationBadgeCount = (activeReservation ? 1 : 0) + pendingReservations.length;

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.logoTile}>
            <Text style={styles.logoTileTxt}>P</Text>
            <View style={styles.logoGreenDot} />
          </View>
          <Text style={styles.brandWordmark}>
            iPark<Text style={styles.brandGreen}>ing</Text>
            <Text style={styles.brandBlue}>Go</Text>
          </Text>
        </View>
        <View style={styles.topActions}>
          <TouchableOpacity style={styles.mapPill} onPress={() => setMapPreviewOpen(true)}>
            <Text style={styles.mapPillTxt}>Ver Mapa ⌄</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() =>
              Alert.alert(
                "Notificacoes",
                activeReservation
                  ? `Reserva ${activeReservation.code} em ${activeReservation.lotName} (${isCheckedIn ? "Check-in validado" : "Aguardando guarita"}).`
                  : "Nenhuma notificacao pendente."
              )
            }
          >
            <Text style={styles.bellTxt}>🔔</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === "explore" && (
          <>
            <View style={styles.searchBox}>
              <Text style={styles.searchPrefix}>◎ Londrina, PR •</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Onde quer estacionar?"
                placeholderTextColor="#64748B"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {(
                [
                  ["all", "Todos"],
                  ["covered", "Coberto"],
                  ["fixed", "Preco fixo"],
                  ["available", "Vagas livres"],
                ] as const
              ).map(([k, lbl]) => {
                const active = filter === k;
                return (
                  <TouchableOpacity
                    key={k}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setFilter(k)}
                  >
                    <Text style={[styles.chipTxt, active && styles.chipActiveTxt]}>{lbl}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {visibleLots.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Nenhum estacionamento encontrado</Text>
                <Text style={styles.emptySub}>
                  Tente outro filtro ou aguarde novos bolsões sincronizados no Supabase.
                </Text>
              </View>
            ) : (
              visibleLots.map((lot) => (
                <TouchableOpacity
                  key={lot.id}
                  activeOpacity={0.86}
                  style={styles.lotCard}
                  onPress={() => setSelectedLot(lot)}
                >
                  <View style={styles.lotHeader}>
                    <View style={{ flex: 1, gap: 6 }}>
                      <Text style={styles.lotName}>{lot.name}</Text>
                      <View style={styles.ratingRow}>
                        <View style={styles.newPill}>
                          <Text style={styles.newPillTxt}>
                            ★ {lot.ratingCount > 0 ? lot.rating.toFixed(1) : "Novo"}
                          </Text>
                        </View>
                        <Text style={styles.reviewCount}>
                          {lot.ratingCount} {lot.ratingCount === 1 ? "avaliacao" : "avaliacoes"}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.priceTag}>
                      R$ {lot.basePrice}
                      {lot.priceModel === "fixed" ? "" : "/h"}
                    </Text>
                  </View>

                  <Text style={styles.lotAddr} numberOfLines={1}>
                    {lot.address}
                  </Text>

                  <Text style={styles.lotMeta}>
                    {lot.spots}/{lot.totalSpots} vagas livres • {lot.covered ? "Coberto" : "Descoberto"} •{" "}
                    {lot.priceModel === "fixed" ? "Preco fixo" : "Por hora"}
                  </Text>
                </TouchableOpacity>
              ))
            )}

            <View style={styles.summaryBar}>
              <Text style={styles.summaryTxt}>
                Encontrados {visibleLots.length} bolsao(oes) em Londrina
              </Text>
              <TouchableOpacity style={styles.summaryBtn} onPress={() => setMapPreviewOpen(true)}>
                <Text style={styles.summaryBtnTxt}>Mostrar no Mapa</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {tab === "active" && (
          <>
            <Text style={styles.sectionTitle}>Reserva em andamento</Text>
            {activeReservation ? (
              <View style={styles.activeCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.activeName}>{activeReservation.lotName}</Text>
                  <Text style={styles.statusPill}>
                    {isCheckedIn ? "Check-in validado" : "Aguardando guarita"}
                  </Text>
                </View>
                <Text style={styles.activeAddr}>{activeReservation.lotAddress}</Text>

                <QrCodeCard
                  value={activeReservation.code}
                  stageCode={isCheckedIn ? "CHECKOUT" : "CHECKIN"}
                  stageLabel={
                    isCheckedIn
                      ? "QR CODE CHECK-OUT (VALIDAR NA GUARITA)"
                      : "QR CODE CHECK-IN (VALIDAR NA GUARITA)"
                  }
                />

                {isCheckedIn ? (
                  <View style={styles.billingBox}>
                    <Text style={styles.billingLine}>Tempo decorrido: {formatElapsed(elapsed)}</Text>
                    <Text style={styles.billingAmount}>
                      Cobranca em andamento: R$ {currentCharge.toFixed(2)}
                    </Text>
                    <Text style={styles.gateHint}>
                      O check-out e a cobranca final so sao concluidos quando a guarita validar este QR Code.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.billingBox}>
                    <Text style={styles.gateHint}>
                      Apresente este QR Code na guarita para liberar o check-in e iniciar a contagem.
                    </Text>
                  </View>
                )}

                <TouchableOpacity style={styles.routeBtn} onPress={() => setRouteOpen(true)}>
                  <Text style={styles.routeTxt}>Abrir Guia de Rota no App</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Nenhuma reserva ativa agora</Text>
                <Text style={styles.emptySub}>Escolha um bolsao na aba Explorar para reservar.</Text>
              </View>
            )}

            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>Reservas pendentes (Programadas)</Text>
            {pendingReservations.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptySub}>Nenhuma reserva programada.</Text>
              </View>
            ) : (
              pendingReservations.map((res) => (
                <View key={res.id} style={styles.lotCard}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.lotName}>{res.lotName}</Text>
                      <Text style={styles.lotMeta}>Programada: {res.scheduledFor || "Em breve"}</Text>
                      <Text style={styles.lotMeta}>Codigo: {res.code}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.primaryBtnSmall}
                      onPress={() => {
                        if (activeReservation) {
                          Alert.alert("Atencao", "Finalize a reserva em andamento antes de iniciar outra rota.");
                          return;
                        }
                        onStartRoute(res);
                        setRouteOpen(true);
                      }}
                    >
                      <Text style={styles.primaryTxt}>Iniciar rota</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {tab === "history" && (
          <>
            <Text style={styles.sectionTitle}>Historico de reservas</Text>
            {history.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptySub}>Suas reservas concluidas aparecerao aqui.</Text>
              </View>
            ) : (
              history.map((item) => (
                <View key={item.id} style={styles.lotCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.lotName}>{item.lotName}</Text>
                    <Text style={styles.priceTag}>
                      R$ {(item.chargedAmount ?? item.basePrice).toFixed(2)}
                    </Text>
                  </View>
                  <Text style={styles.lotAddr}>{item.lotAddress}</Text>
                  <StarRating value={item.ratingGiven || 0} size={18} />
                  {item.suggestionGiven ? (
                    <Text style={styles.suggestionTxt}>Sugestao: "{item.suggestionGiven}"</Text>
                  ) : null}
                </View>
              ))
            )}
          </>
        )}

        {tab === "profile" && (
          <View style={styles.lotCard}>
            <Text style={styles.sectionTitle}>Editar Perfil do Motorista</Text>
            <Text style={styles.lotMeta}>{session.email}</Text>
            <TextInput style={styles.input} placeholder="Nome completo" value={nameInput} onChangeText={setNameInput} />
            <TextInput style={styles.input} placeholder="Telefone / WhatsApp" keyboardType="phone-pad" value={phoneInput} onChangeText={setPhoneInput} />
            <TextInput style={styles.input} placeholder="Placa do veiculo" autoCapitalize="characters" value={plateInput} onChangeText={setPlateInput} />
            <TextInput style={styles.input} placeholder="Modelo do veiculo" value={modelInput} onChangeText={setModelInput} />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                onUpdateProfile({
                  accountName: nameInput.trim() || session.accountName,
                  phone: phoneInput.trim(),
                  vehiclePlate: plateInput.trim().toUpperCase(),
                  vehicleModel: modelInput.trim(),
                });
                setProfileSavedMsg("Perfil atualizado com sucesso.");
              }}
            >
              <Text style={styles.primaryTxt}>Salvar perfil</Text>
            </TouchableOpacity>
            {profileSavedMsg ? <Text style={styles.savedMsg}>{profileSavedMsg}</Text> : null}
            <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
              <Text style={styles.logoutTxt}>Sair da conta</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <View style={styles.tabBar}>
        {(
          [
            ["explore", "Explorar", "🧭", 0],
            ["active", "Reserva", "🎟️", reservationBadgeCount],
            ["history", "Historico", "🕒", 0],
            ["profile", "Perfil", "👤", 0],
          ] as const
        ).map(([k, lbl, icon, badge]) => {
          const isActive = tab === k;
          return (
            <TouchableOpacity key={k} style={styles.tabItem} onPress={() => setTab(k)}>
              <View style={[styles.tabIconWrap, isActive && styles.tabIconWrapActive]}>
                <Text style={styles.tabIcon}>{icon}</Text>
                {badge > 0 && (
                  <View style={styles.badgeDot}>
                    <Text style={styles.badgeDotTxt}>{badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.tabTxt, isActive && styles.tabTxtActive]}>{lbl}</Text>
              {isActive && <View style={styles.activeIndicator} />}
            </TouchableOpacity>
          );
        })}
      </View>

      <Modal visible={Boolean(selectedLot)} transparent animationType="slide" onRequestClose={() => setSelectedLot(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {selectedLot && (
              <>
                <Text style={styles.modalTitle}>{selectedLot.name}</Text>
                <StarRating value={selectedLot.rating} count={selectedLot.ratingCount} size={18} />
                <Text style={styles.modalLine}>Endereco: {selectedLot.address}</Text>
                <Text style={styles.modalLine}>Vagas: {selectedLot.spots} / {selectedLot.totalSpots}</Text>
                <Text style={styles.modalLine}>
                  Cobranca: {selectedLot.priceModel === "fixed" ? "Preco fixo" : "Por hora"} — R$ {selectedLot.basePrice}
                  {selectedLot.priceModel !== "fixed" ? ` (+R$ ${selectedLot.extraHour}/h)` : ""}
                </Text>
                <TouchableOpacity style={styles.primaryBtn} disabled={selectedLot.spots <= 0} onPress={() => handleReserveNow(selectedLot)}>
                  <Text style={styles.primaryTxt}>Reservar e abrir rota no app</Text>
                </TouchableOpacity>
                <TextInput style={styles.input} placeholder="Programar horario (ex: Hoje 18:00)" value={scheduleDate} onChangeText={setScheduleDate} />
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => handleSchedule(selectedLot)}>
                  <Text style={styles.secondaryTxt}>Programar reserva (Pendente)</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedLot(null)}>
                  <Text style={styles.closeTxt}>Fechar</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(pendingReviewReservation)} transparent animationType="fade" onRequestClose={onDismissReview}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {pendingReviewReservation && (
              <>
                <Text style={styles.modalTitle}>Check-out validado na guarita</Text>
                <Text style={styles.modalLine}>
                  {pendingReviewReservation.lotName} — Valor cobrado: R${" "}
                  {(pendingReviewReservation.chargedAmount ?? pendingReviewReservation.basePrice).toFixed(2)}
                </Text>
                <Text style={styles.rateLabel}>Avalie o estabelecimento (1 a 5 estrelas):</Text>
                <StarRating value={reviewStars} editable size={28} onRate={setReviewStars} />
                <TextInput
                  style={styles.input}
                  placeholder="Deixe uma sugestao ou comentario para o estabelecimento..."
                  multiline
                  value={reviewSuggestion}
                  onChangeText={setReviewSuggestion}
                />
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => {
                    onSubmitReview(
                      pendingReviewReservation.id,
                      pendingReviewReservation.lotId,
                      reviewStars,
                      reviewSuggestion.trim()
                    );
                    setTab("history");
                  }}
                >
                  <Text style={styles.primaryTxt}>Enviar avaliacao e sugestao</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={mapPreviewOpen} transparent animationType="slide" onRequestClose={() => setMapPreviewOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Mapa de Bolsoes — Londrina</Text>
            {visibleLots.map((l) => (
              <TouchableOpacity
                key={l.id}
                style={styles.mapItem}
                onPress={() => {
                  setMapPreviewOpen(false);
                  setSelectedLot(l);
                }}
              >
                <Text style={styles.lotName}>📍 {l.name}</Text>
                <Text style={styles.lotMeta}>
                  {l.spots} vagas • R$ {l.basePrice}{l.priceModel === "fixed" ? "" : "/h"}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.closeBtn} onPress={() => setMapPreviewOpen(false)}>
              <Text style={styles.closeTxt}>Fechar mapa</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {activeReservation && (
        <InAppRouteModal
          visible={routeOpen}
          lotName={activeReservation.lotName}
          lotAddress={activeReservation.lotAddress}
          lat={activeReservation.lotLat}
          lng={activeReservation.lotLng}
          userLocation={userLocation}
          onClose={() => setRouteOpen(false)}
          onArriveGate={() => setRouteOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8FAFC" },
  topBar: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoTile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "#0066FF",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  logoTileTxt: { color: "#FFFFFF", fontSize: 21, fontWeight: "900" },
  logoGreenDot: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#00C853",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  brandWordmark: { fontSize: 21, fontWeight: "900", color: "#0F172A", letterSpacing: -0.4 },
  brandGreen: { color: "#00C853" },
  brandBlue: { color: "#0066FF" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  mapPill: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: "#FFFFFF",
  },
  mapPillTxt: { fontSize: 13, fontWeight: "800", color: "#0F172A" },
  bellBtn: { width: 36, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  bellTxt: { fontSize: 19 },
  scroll: { padding: 16, gap: 12, paddingBottom: 24 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
  },
  searchPrefix: { fontSize: 13, fontWeight: "700", color: "#334155" },
  searchInput: { flex: 1, fontSize: 14, color: "#0F172A", paddingVertical: 0 },
  filterRow: { gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  chipActive: { backgroundColor: "#0066FF", borderColor: "#0066FF" },
  chipTxt: { fontSize: 13, fontWeight: "800", color: "#0F172A" },
  chipActiveTxt: { color: "#FFFFFF" },
  lotCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 8,
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  lotHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  lotName: { fontSize: 17, fontWeight: "900", color: "#0F172A" },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  newPill: { backgroundColor: "#DCFCE7", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
  newPillTxt: { color: "#15803D", fontSize: 12, fontWeight: "800" },
  reviewCount: { fontSize: 12, color: "#64748B", fontWeight: "600" },
  priceTag: { fontSize: 18, fontWeight: "900", color: "#0066FF" },
  lotAddr: { fontSize: 13, color: "#334155", fontWeight: "500" },
  lotMeta: { fontSize: 12, color: "#64748B" },
  summaryBar: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  summaryTxt: { flex: 1, fontSize: 13, fontWeight: "700", color: "#0F172A" },
  summaryBtn: { backgroundColor: "#0066FF", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  summaryBtnTxt: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  emptyCard: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 20, alignItems: "center", borderWidth: 1, borderColor: "#E2E8F0", gap: 4 },
  emptyTitle: { fontWeight: "900", fontSize: 14, color: "#0F172A" },
  emptySub: { fontSize: 12, color: "#64748B", textAlign: "center" },
  sectionTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  activeCard: { backgroundColor: "#0B1120", borderRadius: 22, padding: 16, gap: 12 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  activeName: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },
  statusPill: { backgroundColor: "#00C853", color: "#0B1120", fontSize: 11, fontWeight: "900", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  activeAddr: { color: "#CBD5E1", fontSize: 12 },
  billingBox: { backgroundColor: "#1E293B", borderRadius: 12, padding: 12, gap: 4 },
  billingLine: { color: "#CBD5E1", fontSize: 12, fontWeight: "700" },
  billingAmount: { color: "#00C853", fontSize: 15, fontWeight: "900" },
  gateHint: { color: "#94A3B8", fontSize: 12, lineHeight: 17 },
  routeBtn: { backgroundColor: "#00C853", paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  routeTxt: { color: "#0B1120", fontWeight: "900", fontSize: 14 },
  primaryBtn: { backgroundColor: "#0066FF", paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  primaryBtnSmall: { backgroundColor: "#0066FF", paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  primaryTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  secondaryBtn: { backgroundColor: "#E2E8F0", paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  secondaryTxt: { color: "#0F172A", fontWeight: "800", fontSize: 13 },
  suggestionTxt: { fontSize: 12, color: "#334155", fontStyle: "italic" },
  rateLabel: { fontSize: 13, fontWeight: "800", color: "#0F172A" },
  savedMsg: { fontSize: 12, fontWeight: "700", color: "#15803D", textAlign: "center" },
  logoutBtn: { marginTop: 8, backgroundColor: "#FEE2E2", paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  logoutTxt: { color: "#991B1B", fontWeight: "800", fontSize: 13 },
  tabBar: { flexDirection: "row", backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E2E8F0", paddingVertical: 8 },
  tabItem: { flex: 1, alignItems: "center", gap: 3 },
  tabIconWrap: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 999, position: "relative" },
  tabIconWrapActive: { backgroundColor: "#DBEAFE" },
  tabIcon: { fontSize: 18 },
  badgeDot: {
    position: "absolute",
    top: -2,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 999,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeDotTxt: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  tabTxt: { fontSize: 11, fontWeight: "700", color: "#475569" },
  tabTxtActive: { color: "#0066FF", fontWeight: "900" },
  activeIndicator: { width: 18, height: 4, borderRadius: 999, backgroundColor: "#0066FF", marginTop: 1 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(11,17,32,0.7)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 10 },
  modalTitle: { fontSize: 19, fontWeight: "900", color: "#0F172A" },
  modalLine: { fontSize: 13, color: "#334155" },
  mapItem: { padding: 12, borderRadius: 12, backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E2E8F0", gap: 2 },
  input: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: "#0F172A" },
  closeBtn: { alignItems: "center", paddingVertical: 8 },
  closeTxt: { color: "#64748B", fontWeight: "800" },
});
