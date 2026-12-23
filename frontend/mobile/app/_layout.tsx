
import { useFonts } from 'expo-font';
import {
  DefaultTheme,
  Stack,
  ThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { AuthProvider } from '@/contexts/AuthContext';

export {
  ErrorBoundary,
} from 'expo-router';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    Montreux: require('../assets/fonts/montreux.otf'),

    MontserratRegular: require('../assets/fonts/montserrat-regular.ttf'),
    MontserratMedium: require('../assets/fonts/montserrat-medium.ttf'),
    MontserratSemiBold: require('../assets/fonts/montserrat-semiBold.ttf'),
    MontserratBold: require('../assets/fonts/montserrat-bold.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  return (
    <ThemeProvider value={DefaultTheme}>
      <StatusBar style="dark" />
      <AuthProvider>
        <Stack>
          <Stack.Screen
            name="index"
            options={{ headerShown: false }}
          />

          <Stack.Screen
            name="onboarding"
            options={{ headerShown: false }}
          />

          <Stack.Screen
            name="(auth)"
            options={{ headerShown: false }}
          />

          <Stack.Screen
            name="(tabs)"
            options={{ headerShown: false }}
          />

          {/* GROUPS */}
          <Stack.Screen
            name="(groups)"
            options={{ headerShown: false }}
          />

          {/* PROFILE */}
          <Stack.Screen
            name="(profile)"
            options={{ headerShown: false }}
          />

          {/* JOIN GROUP (BL-05, supports public deep link /join/:joinCode) */}
          <Stack.Screen
            name="join"
            options={{ headerShown: false }}
          />

          {/* RECEIPTS (BL-20) */}
          <Stack.Screen
            name="(receipts)"
            options={{ headerShown: false }}
          />

          {/* TRANSACTIONS (BL-10) */}
          <Stack.Screen
            name="(transactions)"
            options={{ headerShown: false }}
          />

          <Stack.Screen
            name="modal"
            options={{ presentation: 'modal' }}
          />
        </Stack>
      </AuthProvider>
    </ThemeProvider>
  );
}