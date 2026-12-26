import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";

interface Props {
  value: string;
  stageLabel: string;
  stageCode?: "CHECKIN" | "CHECKOUT";
  size?: number;
}

export function parseScannedPassCode(raw: string): string {
  const trimmed = String(raw || "").trim().toUpperCase();
  if (!trimmed) return "";
  if (trimmed.startsWith("IPARKING:")) {
    const parts = trimmed.split(":");
    if (parts.length >= 2 && parts[1]) return parts[1].trim();
  }
  const match = trimmed.match(/[A-Z0-9]{4,12}/);
  return match ? match[0] : trimmed;
}

function buildMatrix(text: string, n = 21): boolean[][] {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };

  const grid: boolean[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => false)
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || center;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const inFinder =
        (r < 8 && c < 8) ||
        (r < 8 && c >= n - 8) ||
        (r >= n - 8 && c < 8);
      if (inFinder) continue;
      grid[r][c] = rand() > 0.46;
    }
  }
  return grid;
}

export function QrCodeCard({
  value,
  stageLabel,
  stageCode = "CHECKIN",
  size = 176,
}: Props) {
  const cleanCode = String(value || "").trim().toUpperCase();
  const payload = `IPARKING:${cleanCode}:${stageCode}`;
  const matrix = useMemo(() => buildMatrix(payload, 21), [payload]);
  const cell = Math.max(5, Math.floor(size / matrix.length));

  return (
    <View style={styles.wrap}>
      <Text style={styles.stage}>{stageLabel}</Text>
      <View style={[styles.qrFrame, { padding: 10 }]}>
        {matrix.map((row, rIdx) => (
          <View key={rIdx} style={{ flexDirection: "row" }}>
            {row.map((on, cIdx) => (
              <View
                key={cIdx}
                style={{
                  width: cell,
                  height: cell,
                  backgroundColor: on ? "#0B1120" : "#FFFFFF",
                }}
              />
            ))}
          </View>
        ))}
      </View>
      <Text style={styles.code}>{cleanCode}</Text>
      <Text style={styles.payload}>{payload}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    alignItems: "center",
    gap: 6,
  },
  stage: {
    fontSize: 11,
    fontWeight: "900",
    color: "#0066FF",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  qrFrame: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  code: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0B1120",
    letterSpacing: 3,
  },
  payload: {
    fontSize: 10,
    color: "#64748B",
    fontWeight: "700",
  },
});
