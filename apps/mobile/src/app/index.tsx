import { ScrollView, View } from "react-native";
import { useColorScheme } from "nativewind";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import {
  getActiveMobileStorageProviderType,
  isSupabaseMobileConfigured,
} from "@/lib/supabase";

export default function HomeScreen() {
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const supabaseReady = isSupabaseMobileConfigured();
  const storageProvider = getActiveMobileStorageProviderType();

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="p-4 gap-4"
    >
      <View className="gap-1.5">
        <Text className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Android-каркас v0.1.0
        </Text>
        <Text className="text-2xl font-semibold text-foreground">
          SES-helper
        </Text>
        <Text className="text-sm text-muted-foreground">
          Інформаційна база знань. Дизайн синхронізовано з Web-версією (нейтральна
          палітра Light/Dark).
        </Text>
      </View>

      <View className="flex-row">
        <Button
          variant="outline"
          size="sm"
          label={isDark ? "Увімкнути світлу тему" : "Увімкнути темну тему"}
          onPress={toggleColorScheme}
        />
      </View>

      <Card>
        <CardTitle>Стан підключення Supabase</CardTitle>
        <CardDescription>
          {supabaseReady
            ? "Підключення налаштовано через apps/mobile/.env."
            : "Очікує налаштування EXPO_PUBLIC_SUPABASE_URL та ключа у apps/mobile/.env."}
        </CardDescription>
      </Card>

      <Card>
        <CardTitle>Сховище файлів і нативний PDF</CardTitle>
        <CardDescription>
          Активний провайдер: {storageProvider}. Проєкт налаштовано на Expo
          Development Build (CNG) для підтримки нативного перегляду PDF та
          офлайн-кешу SQLite.
        </CardDescription>
      </Card>
    </ScrollView>
  );
}
