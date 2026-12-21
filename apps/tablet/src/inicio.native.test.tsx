import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../App';
import { definirPreferencia } from './preferencias';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));
jest.mock(
  'lucide-react-native',
  () =>
    new Proxy(
      {},
      {
        get: (_alvo, nome) => (nome === '__esModule' ? false : () => null),
      },
    ),
);
jest.mock(
  'react-native-safe-area-context',
  () =>
    jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  mockPush.mockClear();
  act(() => {
    definirPreferencia('idioma', 'pt-BR');
  });
});

it('a ação principal abre a área profissional e a demonstração é secundária', () => {
  render(<App />);
  fireEvent.press(screen.getByText('Entrar na área profissional'));
  expect(mockPush).toHaveBeenCalledWith('/aplicar');
  fireEvent.press(screen.getByText('Ver demonstração'));
  expect(screen.getByText('Que figura é esta?')).toBeTruthy();
  expect(screen.getByLabelText('Carro')).toBeTruthy();
});

it('troca o idioma da apresentação, inclusive os rótulos de acessibilidade', () => {
  render(<App />);
  act(() => {
    definirPreferencia('idioma', 'en-US');
  });
  expect(screen.getByText("Children's phonological assessment")).toBeTruthy();
  fireEvent.press(screen.getByText('View demo'));
  expect(screen.getByLabelText('Car')).toBeTruthy();
});
