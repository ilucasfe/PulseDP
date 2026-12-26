import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "iParkingGo",
  slug: "iparkinggo",
  version: "6.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  splash: {
    image: "./assets/splash.png",
    resizeMode: "contain",
    backgroundColor: "#0B1120",
  },
  plugins: [
    [
      "expo-splash-screen",
      {
        backgroundColor: "#0B1120",
        image: "./assets/splash-icon.png",
        imageWidth: 200,
      },
    ],
    [
      "expo-camera",
      {
        cameraPermission:
          "Permita o acesso a camera para escanear o QR Code de check-in.",
      },
    ],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "Permita o acesso a localizacao para tracar rotas ate o estacionamento.",
      },
    ],
  ],
  android: {
    package: "com.iparkinggo.app",
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#0B57FF",
    },
    permissions: [
      "INTERNET",
      "CAMERA",
      "ACCESS_FINE_LOCATION",
      "ACCESS_COARSE_LOCATION",
    ],
  },
  extra: {
    apiBaseUrl:
      process.env.EXPO_PUBLIC_API_BASE_URL || "https://iparking-six.vercel.app",
  },
};

export default config;
