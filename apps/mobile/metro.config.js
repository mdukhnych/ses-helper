const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Підтримка npm workspaces: спостерігаємо за спільним пакетом у корені монорепозиторію
config.watchFolders = [monorepoRoot];

// Пріоритет локального node_modules apps/mobile для ізоляції Tailwind v3 та React Native версій
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];

module.exports = withNativeWind(config, {
  input: "./src/global.css",
});
