import { Stack } from 'expo-router';
import { useSincronizarAparencia, useTema } from '../src/tema';

export default function Layout() {
  const { cores } = useTema();
  useSincronizarAparencia();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: cores.fundo },
        animation: 'fade',
      }}
    />
  );
}
