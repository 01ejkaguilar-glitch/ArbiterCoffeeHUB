type AppNavigator = (path: string) => void | Promise<void>;

let registeredNavigator: AppNavigator | null = null;

/**
 * Registers the app-level router navigate handler once at startup so non-React
 * modules (e.g., native push handlers) and contexts can navigate without
 * creating circular or mixed static/dynamic imports on `@/app/router`.
 */
export function registerAppNavigator(fn: AppNavigator): void {
  registeredNavigator = fn;
}

export function navigateApp(path: string): void {
  if (!registeredNavigator) return;
  void registeredNavigator(path);
}

export function resetAppNavigatorForTests(): void {
  registeredNavigator = null;
}
