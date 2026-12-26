import "@/global.css";

import { useEffect } from "react";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NEUTRAL_THEME_HEX } from "@ses-helper/shared";

SplashScreen.preventAutoHideAsync();

const LIGHT_NAV_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: NEUTRAL_THEME_HEX.light.background,
    card: NEUTRAL_THEME_HEX.light.card,
    text: NEUTRAL_THEME_HEX.light.foreground,
    border: NEUTRAL_THEME_HEX.light.border,
    primary: NEUTRAL_THEME_HEX.light.primary,
  },
};

const DARK_NAV_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: NEUTRAL_THEME_HEX.dark.background,
    card: NEUTRAL_THEME_HEX.dark.card,
    text: NEUTRAL_THEME_HEX.dark.foreground,
    border: NEUTRAL_THEME_HEX.dark.border,
    primary: NEUTRAL_THEME_HEX.dark.primary,
  },
};

export default function RootLayout() {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={isDark ? DARK_NAV_THEME : LIGHT_NAV_THEME}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerTitle: "SES-helper",
            headerShadowVisible: false,
          }}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
