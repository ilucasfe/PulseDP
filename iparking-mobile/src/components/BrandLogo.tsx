import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";

interface Props {
  size?: number;
  showWordmark?: boolean;
}

export function BrandLogo({ size = 38, showWordmark = false }: Props) {
  const radius = Math.round(size * 0.36);
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.iconWrap,
          {
            width: size,
            height: size,
            borderRadius: radius,
          },
        ]}
      >
        <Image
          source={require("../../assets/logo-pequeno.png")}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
        />
      </View>
      {showWordmark && (
        <Text style={styles.wordmark}>
          iPark<Text style={styles.green}>ing</Text>
          <Text style={styles.blue}>Go</Text>
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconWrap: {
    overflow: "hidden",
    backgroundColor: "#0B57FF",
    borderWidth: 1.5,
    borderColor: "#DBEAFE",
  },
  wordmark: { fontSize: 19, fontWeight: "900", color: "#0F172A", letterSpacing: -0.4 },
  green: { color: "#00C853" },
  blue: { color: "#0066FF" },
});
