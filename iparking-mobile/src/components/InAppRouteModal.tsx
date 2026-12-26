import React, { useEffect, useState } from "react";
import { Modal, View, Text, TouchableOpacity, Linking, StyleSheet } from "react-native";

interface Props {
  visible: boolean;
  lotName: string;
  lotAddress: string;
  lat: number;
  lng: number;
  userLocation: { lat: number; lng: number } | null;
  onClose: () => void;
  onArriveGate: () => void;
}

function calcDistanceKm(
  a: { lat: number; lng: number } | null,
  lat: number,
  lng: number
) {
  if (!a) return 2.4;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat - a.lat);
  const dLng = toRad(lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return km > 0.1 ? Number(km.toFixed(1)) : 1.2;
}

export function InAppRouteModal({
  visible,
  lotName,
  lotAddress,
  lat,
  lng,
  userLocation,
  onClose,
  onArriveGate,
}: Props) {
  const [progress, setProgress] = useState(0.22);
  const totalKm = calcDistanceKm(userLocation, lat, lng);
  const etaMin = Math.max(2, Math.round((totalKm / 28) * 60 * (1 - progress)));

  useEffect(() => {
    if (!visible) return;
    setProgress(0.22);
    const id = setInterval(() => {
      setProgress((p) => (p >= 0.92 ? 0.92 : Number((p + 0.08).toFixed(2))));
    }, 1500);
    return () => clearInterval(id);
  }, [visible]);

  function openMapsExternal() {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
    Linking.openURL(url).catch(() => {
      Linking.openURL(`geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(lotName)})`);
    });
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.topCard}>
          <Text style={styles.badge}>GUIA DE ROTA NO APP</Text>
          <Text style={styles.title}>{lotName}</Text>
          <Text style={styles.addr}>{lotAddress}</Text>
          <View style={styles.metrics}>
            <Text style={styles.metric}>ETA: {etaMin} min</Text>
            <Text style={styles.metric}>Dist.: {(totalKm * (1 - progress * 0.7)).toFixed(1)} km</Text>
          </View>
        </View>

        {/* Simulated live route canvas */}
        <View style={styles.mapCanvas}>
          <View style={styles.gridLineH} />
          <View style={styles.gridLineV} />
          <View style={styles.routeLine} />
          <View style={[styles.carPin, { bottom: `${16 + progress * 56}%` }]}>
            <Text style={styles.pinTxt}>VOCE</Text>
          </View>
          <View style={styles.destPin}>
            <Text style={styles.pinTxt}>P</Text>
          </View>
          <View style={styles.instructionBox}>
            <Text style={styles.instTitle}>
              {progress < 0.5
                ? "Siga em frente pela via principal"
                : progress < 0.85
                ? "Prepare-se para entrar na faixa da guarita"
                : "Voce chegou proximo ao estacionamento"}
            </Text>
          </View>
        </View>

        <View style={styles.bottomActions}>
          <TouchableOpacity style={styles.primaryBtn} onPress={onArriveGate}>
            <Text style={styles.primaryTxt}>Cheguei na guarita (Mostrar QR)</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ghostBtn} onPress={openMapsExternal}>
            <Text style={styles.ghostTxt}>Abrir no Google Maps (opcional)</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeTxt}>Minimizar rota</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0B1120", padding: 16, gap: 14, justifyContent: "space-between" },
  topCard: { backgroundColor: "#111827", borderRadius: 20, padding: 16, gap: 6, borderWidth: 1, borderColor: "#1E293B" },
  badge: { color: "#00C853", fontSize: 11, fontWeight: "900", letterSpacing: 1 },
  title: { color: "#FFFFFF", fontSize: 20, fontWeight: "900" },
  addr: { color: "#94A3B8", fontSize: 13 },
  metrics: { flexDirection: "row", gap: 16, marginTop: 4 },
  metric: { color: "#E2E8F0", fontWeight: "800", fontSize: 13 },
  mapCanvas: { flex: 1, backgroundColor: "#162032", borderRadius: 24, overflow: "hidden", position: "relative", justifyContent: "flex-end", padding: 16, borderWidth: 1, borderColor: "#26354D" },
  gridLineH: { position: "absolute", top: "45%", left: 0, right: 0, height: 1, backgroundColor: "rgba(148,163,184,0.18)" },
  gridLineV: { position: "absolute", left: "50%", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(148,163,184,0.18)" },
  routeLine: { position: "absolute", left: "49%", top: "22%", bottom: "20%", width: 6, borderRadius: 999, backgroundColor: "#0066FF" },
  carPin: { position: "absolute", left: "44%", backgroundColor: "#00C853", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  destPin: { position: "absolute", left: "46%", top: "14%", backgroundColor: "#0066FF", width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#FFFFFF" },
  pinTxt: { color: "#FFFFFF", fontWeight: "900", fontSize: 11 },
  instructionBox: { backgroundColor: "rgba(11,17,32,0.92)", borderRadius: 16, padding: 14, borderWidth: 1, borderColor: "#334155" },
  instTitle: { color: "#FFFFFF", fontWeight: "800", fontSize: 14, textAlign: "center" },
  bottomActions: { gap: 10 },
  primaryBtn: { backgroundColor: "#00C853", paddingVertical: 14, borderRadius: 14, alignItems: "center" },
  primaryTxt: { color: "#0B1120", fontWeight: "900", fontSize: 14 },
  ghostBtn: { backgroundColor: "#1E293B", paddingVertical: 12, borderRadius: 14, alignItems: "center" },
  ghostTxt: { color: "#E2E8F0", fontWeight: "700", fontSize: 13 },
  closeBtn: { alignItems: "center", paddingVertical: 8 },
  closeTxt: { color: "#94A3B8", fontWeight: "700" },
});
