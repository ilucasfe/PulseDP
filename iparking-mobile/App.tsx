import React, { useEffect, useState } from "react";
import { SafeAreaView, View, StyleSheet, StatusBar, Alert } from "react-native";
import * as Location from "expo-location";
import { Camera } from "expo-camera";
import { BrandLogo } from "./src/components/BrandLogo";
import { LoginScreen } from "./src/screens/auth/LoginScreen";
import { DriverScreen } from "./src/screens/driver/DriverScreen";
import { PartnerScreen } from "./src/screens/partner/PartnerScreen";
import { ParkingLot, Reservation, UserSession } from "./src/types/parking";
import { fetchWorkspaceLots, syncWorkspaceAction } from "./src/api/client";
import { parseScannedPassCode } from "./src/components/QrCodeCard";

export default function App() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [pendingReviewId, setPendingReviewId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [syncStatus, setSyncStatus] = useState("Aguardando");

  useEffect(() => {
    (async () => {
      try {
        const loc = await Location.requestForegroundPermissionsAsync();
        if (loc.status === "granted") {
          const pos = await Location.getCurrentPositionAsync({});
          setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        }
      } catch {}
      try {
        await Camera.requestCameraPermissionsAsync();
      } catch {}
    })();
  }, []);

  async function refreshLots(currentSession: UserSession | null = session) {
    if (!currentSession) return;
    setSyncStatus("Sincronizando...");
    const remote = await fetchWorkspaceLots(
      currentSession.role === "partner" ? currentSession.email : undefined
    );
    setLots(remote);
    setSyncStatus(`Ativo (${remote.length} bolsao(oes))`);
  }

  useEffect(() => {
    if (!session) return;
    refreshLots(session);
  }, [session]);

  if (!session) {
    return <LoginScreen onAuthenticated={setSession} />;
  }

  const activeReservation =
    reservations.find(
      (r) =>
        r.driverEmail === session.email &&
        (r.status === "routing" || r.status === "checked_in")
    ) || null;

  const pendingReservations = reservations.filter(
    (r) => r.driverEmail === session.email && r.status === "pending"
  );

  const history = reservations.filter(
    (r) => r.driverEmail === session.email && r.status === "completed"
  );

  const pendingReviewReservation =
    reservations.find(
      (r) => r.id === pendingReviewId && r.driverEmail === session.email
    ) || null;

  function handleReserve(lot: ParkingLot, mode: "immediate" | "scheduled", scheduledFor?: string) {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const next: Reservation = {
      id: `res-${Date.now()}`,
      lotId: lot.id,
      lotName: lot.name,
      lotAddress: lot.address,
      lotLat: lot.lat,
      lotLng: lot.lng,
      code,
      status: mode === "immediate" ? "routing" : "pending",
      mode,
      scheduledFor,
      priceModel: lot.priceModel,
      basePrice: lot.basePrice,
      extraHour: lot.extraHour,
      driverEmail: session.email,
      createdAt: Date.now(),
    };
    setReservations((prev) => [next, ...prev]);
    if (mode === "immediate") {
      setLots((prev) => prev.map((l) => (l.id === lot.id ? { ...l, spots: Math.max(0, l.spots - 1) } : l)));
      syncWorkspaceAction({ action: "adjust-spots", id: lot.id, delta: -1 });
    }
  }

  function handleStartRoute(reservation: Reservation) {
    setReservations((prev) => prev.map((r) => (r.id === reservation.id ? { ...r, status: "routing" } : r)));
  }

  function handleSubmitReview(reservationId: string, lotId: string, stars: number, suggestion: string) {
    setReservations((prev) =>
      prev.map((r) => (r.id === reservationId ? { ...r, ratingGiven: stars, suggestionGiven: suggestion } : r))
    );
    setLots((prev) =>
      prev.map((l) => {
        if (l.id !== lotId) return l;
        const count = l.ratingCount + 1;
        const avg = (l.rating * l.ratingCount + stars) / count;
        return { ...l, rating: avg, ratingCount: count };
      })
    );
    setPendingReviewId(null);
  }

  async function handleUpdateLot(updated: ParkingLot) {
    setLots((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    const res = await syncWorkspaceAction({
      action: "update-lot",
      id: updated.id,
      name: updated.name,
      address: updated.address,
      cep: updated.cep,
      city: updated.city,
      state_uf: updated.stateUf,
      total_spots: updated.totalSpots,
      available_spots: updated.spots,
      base_price: updated.basePrice,
      extra_price: updated.extraHour,
      price_model: updated.priceModel,
      covered: updated.covered,
      opening_hours: updated.openingHours,
    });
    setSyncStatus(res.ok ? "Sincronizado" : "Pendente (offline)");
  }

  async function handleAdjustSpots(lotId: string, delta: number) {
    setLots((prev) => prev.map((l) => (l.id === lotId ? { ...l, spots: Math.max(0, Math.min(l.totalSpots, l.spots + delta)) } : l)));
    const res = await syncWorkspaceAction({ action: "adjust-spots", id: lotId, delta });
    setSyncStatus(res.ok ? "Sincronizado" : "Pendente (offline)");
  }

  async function handleTogglePause(lotId: string) {
    setLots((prev) => prev.map((l) => (l.id === lotId ? { ...l, paused: !l.paused } : l)));
    const res = await syncWorkspaceAction({ action: "toggle-pause", id: lotId });
    setSyncStatus(res.ok ? "Sincronizado" : "Pendente (offline)");
  }

  async function handleCreateLot(lot: ParkingLot) {
    setLots((prev) => [lot, ...prev]);
    const res = await syncWorkspaceAction({
      action: "create-lot",
      account_email: session.email,
      account_name: session.accountName,
      name: lot.name,
      cnpj: lot.cnpj,
      address: lot.address,
      cep: lot.cep,
      street: lot.street,
      number: lot.number,
      complement: lot.complement,
      neighborhood: lot.neighborhood,
      city: lot.city,
      state_uf: lot.stateUf,
      total_spots: lot.totalSpots,
      available_spots: lot.spots,
      base_price: lot.basePrice,
      extra_price: lot.extraHour,
      price_model: lot.priceModel,
      covered: lot.covered,
      lat: lot.lat,
      lng: lot.lng,
    });
    if (res.ok) {
      setSyncStatus("Sincronizado com Supabase");
      await refreshLots(session);
    } else {
      setSyncStatus("Erro ao sincronizar");
      Alert.alert("Aviso de sincronizacao", res.error || "Salvo localmente; verifique o /api/workspace.");
    }
  }

  async function handleDeleteLot(lotId: string) {
    setLots((prev) => prev.filter((l) => l.id !== lotId));
    const res = await syncWorkspaceAction({ action: "delete-lot", id: lotId });
    setSyncStatus(res.ok ? "Sincronizado" : "Pendente (offline)");
  }

  function handleConfirmGateCode(rawCode: string): string {
    const clean = parseScannedPassCode(rawCode);
    if (!clean) return "Informe ou escaneie um QR Code valido.";

    const target = reservations.find(
      (r) => r.code.toUpperCase() === clean && r.status !== "completed" && r.status !== "cancelled"
    );
    if (!target) return `Codigo ${clean} nao encontrado ou reserva ja finalizada.`;

    if (target.status === "pending" || target.status === "routing") {
      const checkedInAt = Date.now();
      setReservations((prev) =>
        prev.map((r) => (r.id === target.id ? { ...r, status: "checked_in", checkedInAt } : r))
      );
      return `Check-in validado na guarita para ${target.lotName}! Contagem de cobranca iniciada.`;
    }

    // Check-out ONLY valid after check-in on the gate
    const completedAt = Date.now();
    const elapsedSec = target.checkedInAt
      ? Math.max(1, Math.floor((completedAt - target.checkedInAt) / 1000))
      : 60;
    const hours = Math.max(1, Math.ceil(elapsedSec / 3600));
    const amount =
      target.priceModel === "fixed"
        ? target.basePrice
        : target.basePrice + (hours - 1) * (target.extraHour || target.basePrice);

    setReservations((prev) =>
      prev.map((r) =>
        r.id === target.id
          ? { ...r, status: "completed", completedAt, chargedAmount: amount }
          : r
      )
    );
    setLots((prev) =>
      prev.map((l) =>
        l.id === target.lotId
          ? { ...l, spots: Math.min(l.totalSpots, l.spots + 1), revenue: l.revenue + amount }
          : l
      )
    );
    syncWorkspaceAction({ action: "adjust-spots", id: target.lotId, delta: 1 });
    setPendingReviewId(target.id);

    return `Check-out validado na guarita! Cobranca final: R$ ${amount.toFixed(2)}.`;
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" />
      {session.role !== "driver" && (
        <View style={styles.header}>
          <BrandLogo size={38} showWordmark />
        </View>
      )}

      {session.role === "driver" ? (
        <DriverScreen
          session={session}
          lots={lots}
          activeReservation={activeReservation}
          pendingReservations={pendingReservations}
          history={history}
          pendingReviewReservation={pendingReviewReservation}
          userLocation={userLocation}
          onUpdateProfile={(patch) => setSession((prev) => (prev ? { ...prev, ...patch } : prev))}
          onReserve={handleReserve}
          onStartRoute={handleStartRoute}
          onSubmitReview={handleSubmitReview}
          onDismissReview={() => setPendingReviewId(null)}
          onLogout={() => setSession(null)}
        />
      ) : (
        <PartnerScreen
          session={session}
          lots={lots}
          activeReservation={
            reservations.find((r) => r.status === "routing" || r.status === "checked_in") || null
          }
          syncStatus={syncStatus}
          onRefreshLots={() => refreshLots(session)}
          onAdjustSpots={handleAdjustSpots}
          onTogglePause={handleTogglePause}
          onCreateLot={handleCreateLot}
          onUpdateLot={handleUpdateLot}
          onDeleteLot={handleDeleteLot}
          onConfirmGateCode={handleConfirmGateCode}
          onLogout={() => setSession(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F4F7FB" },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
