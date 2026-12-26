import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

interface Props {
  value: number;
  count?: number;
  editable?: boolean;
  onRate?: (stars: number) => void;
  size?: number;
}

export function StarRating({
  value,
  count,
  editable = false,
  onRate,
  size = 16,
}: Props) {
  const stars = [1, 2, 3, 4, 5];
  return (
    <View style={styles.row}>
      {stars.map((s) => {
        const filled = s <= Math.round(value);
        if (!editable) {
          return (
            <Text key={s} style={{ fontSize: size, color: filled ? "#F59E0B" : "#CBD5E1" }}>
              ★
            </Text>
          );
        }
        return (
          <TouchableOpacity key={s} onPress={() => onRate?.(s)} hitSlop={6}>
            <Text style={{ fontSize: size, color: filled ? "#F59E0B" : "#CBD5E1" }}>
              ★
            </Text>
          </TouchableOpacity>
        );
      })}
      {typeof count === "number" && (
        <Text style={styles.label}>
          {value > 0 ? value.toFixed(1) : "Novo"} ({count})
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 3 },
  label: { marginLeft: 4, fontSize: 12, color: "#64748B", fontWeight: "700" },
});
