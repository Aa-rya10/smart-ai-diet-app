import { Stack } from 'expo-router';
import React from 'react';

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="customize-diet" />
      <Stack.Screen name="edit-profile" />
      <Stack.Screen name="feedback" />
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
