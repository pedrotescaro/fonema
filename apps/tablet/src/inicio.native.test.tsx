import { expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import App from '../App';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));
jest.mock('lucide-react-native', () => ({
  ArrowLeft: () => null,
  ArrowRight: () => null,
  CarFront: () => null,
  Fish: () => null,
  KeyRound: () => null,
  Play: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () =>
    jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

it('abre a área profissional pela tela de início', () => {
  render(<App />);
  fireEvent.press(screen.getByText('Abrir área profissional'));
  expect(mockPush).toHaveBeenCalledWith('/aplicar');
});
