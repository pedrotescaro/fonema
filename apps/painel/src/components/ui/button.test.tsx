// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Button } from './button';

afterEach(cleanup);

it('confirma somente quando a ação está habilitada', () => {
  const onClick = vi.fn();
  const { rerender } = render(
    <Button disabled onClick={onClick}>
      Confirmar revisão
    </Button>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar revisão' }));
  expect(onClick).not.toHaveBeenCalled();
  rerender(<Button onClick={onClick}>Confirmar revisão</Button>);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar revisão' }));
  expect(onClick).toHaveBeenCalledTimes(1);
});
