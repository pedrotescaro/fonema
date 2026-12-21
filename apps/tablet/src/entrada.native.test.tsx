import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { definirPreferencia } from './preferencias';
import { Entrada } from './telas/Entrada';

interface AuthFalso {
  criarConta: jest.Mock<(e: string, s: string) => Promise<void>>;
  entrarComEmail: jest.Mock<(e: string, s: string) => Promise<void>>;
  entrarComGoogle: jest.Mock<() => Promise<boolean>>;
  pedirRedefinicao: jest.Mock<(e: string) => Promise<void>>;
  verificarCodigo: jest.Mock<(c: string) => Promise<string>>;
  salvarNovaSenha: jest.Mock<(c: string, s: string) => Promise<void>>;
}
jest.mock('./autenticacao', () => ({
  criarConta: jest.fn(),
  entrarComEmail: jest.fn(),
  entrarComGoogle: jest.fn(),
  pedirRedefinicao: jest.fn(),
  verificarCodigo: jest.fn(),
  salvarNovaSenha: jest.fn(),
}));
const mockAuth = jest.requireMock<AuthFalso>('./autenticacao');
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

beforeEach(() => {
  jest.resetAllMocks();
  act(() => {
    definirPreferencia('idioma', 'pt-BR');
  });
});

it('valida o cadastro: e-mail, senha mínima e confirmação', async () => {
  render(<Entrada />);
  fireEvent.press(screen.getByText('Ainda não tem conta? Criar conta'));
  fireEvent.changeText(screen.getByLabelText('E-mail'), 'fono@exemplo');
  fireEvent.changeText(screen.getByLabelText('Senha'), '1234567');
  fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'outra');
  fireEvent.press(screen.getAllByText('Criar conta').at(-1) as never);
  expect(screen.getByText('Confira o endereço de e-mail.')).toBeTruthy();
  expect(screen.getByText('Use pelo menos 8 caracteres.')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('E-mail'), 'fono@exemplo.com');
  fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-forte-1');
  fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'senha-forte-2');
  fireEvent.press(screen.getAllByText('Criar conta').at(-1) as never);
  expect(screen.getByText('As senhas não são iguais.')).toBeTruthy();
  expect(mockAuth.criarConta).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'senha-forte-1');
  fireEvent.press(screen.getAllByText('Criar conta').at(-1) as never);
  await waitFor(() => {
    expect(mockAuth.criarConta).toHaveBeenCalledWith('fono@exemplo.com', 'senha-forte-1');
  });
});

it('mostra e oculta a senha', () => {
  render(<Entrada />);
  const senha = screen.getByLabelText('Senha');
  expect(senha.props.secureTextEntry).toBe(true);
  fireEvent.press(screen.getByLabelText('Mostrar senha'));
  expect(screen.getByLabelText('Senha').props.secureTextEntry).toBe(false);
  expect(screen.getByLabelText('Ocultar senha')).toBeTruthy();
});

it('mostra erro de muitas tentativas e de rede ao entrar', async () => {
  mockAuth.entrarComEmail.mockRejectedValueOnce({ code: 'auth/too-many-requests' });
  render(<Entrada />);
  fireEvent.changeText(screen.getByLabelText('E-mail'), 'fono@exemplo.com');
  fireEvent.changeText(screen.getByLabelText('Senha'), 'qualquer');
  fireEvent.press(screen.getAllByText('Entrar').at(-1) as never);
  expect(
    await screen.findByText('Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.'),
  ).toBeTruthy();
  mockAuth.entrarComEmail.mockRejectedValueOnce({ code: 'auth/network-request-failed' });
  fireEvent.press(screen.getAllByText('Entrar').at(-1) as never);
  expect(
    await screen.findByText('Sem conexão com a internet. Confira a rede e tente novamente.'),
  ).toBeTruthy();
});

it('esqueci a senha: mensagem neutra e link expirado no app', async () => {
  mockAuth.pedirRedefinicao.mockResolvedValue(undefined);
  mockAuth.verificarCodigo.mockRejectedValueOnce({ code: 'auth/expired-action-code' });
  render(<Entrada />);
  fireEvent.press(screen.getByText('Esqueci minha senha'));
  fireEvent.changeText(screen.getByLabelText('E-mail'), 'ninguem@exemplo.com');
  fireEvent.press(screen.getByText('Enviar link'));
  expect(
    await screen.findByText(/Se houver uma conta com ninguem@exemplo\.com, o link chega/u),
  ).toBeTruthy();
  fireEvent.press(screen.getByText('Já recebi o link'));
  fireEvent.changeText(
    screen.getByLabelText('Link ou código recebido por e-mail'),
    'https://x.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=codigoAntigo123456789',
  );
  fireEvent.press(screen.getByText('Continuar'));
  expect(await screen.findByText('Este link expirou. Peça um novo link.')).toBeTruthy();
  expect(screen.getByText('Pedir novo link')).toBeTruthy();
});

it('redefine a senha pelo link e volta para entrar com a nova senha', async () => {
  mockAuth.verificarCodigo.mockResolvedValue('fono@exemplo.com');
  mockAuth.salvarNovaSenha.mockResolvedValue(undefined);
  render(<Entrada />);
  fireEvent.press(screen.getByText('Esqueci minha senha'));
  fireEvent.press(screen.getByText('Já recebi o link'));
  fireEvent.changeText(
    screen.getByLabelText('Link ou código recebido por e-mail'),
    'https://x.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=codigoValido123456789',
  );
  fireEvent.press(screen.getByText('Continuar'));
  expect(await screen.findByText('Nova senha para fono@exemplo.com')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Nova senha'), 'nova-senha-9');
  fireEvent.changeText(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-9');
  fireEvent.press(screen.getByText('Salvar nova senha'));
  expect(await screen.findByText('Senha alterada. Entre com a nova senha.')).toBeTruthy();
  expect(mockAuth.salvarNovaSenha).toHaveBeenCalledWith('codigoValido123456789', 'nova-senha-9');
});
