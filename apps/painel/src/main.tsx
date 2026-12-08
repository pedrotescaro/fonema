import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  ClipboardCheck,
  Fish,
  Images,
  KeyRound,
  Mic,
  Play,
} from 'lucide-react';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import '@fontsource-variable/comfortaa';
import '@fontsource-variable/inter';
import './styles.css';

const monogram = `${import.meta.env.BASE_URL}monograma.png`;
const Clinica = lazy(async () => ({ default: (await import('./clinica')).Clinica }));

const workflow = [
  {
    icon: Images,
    title: 'Apresentar figuras',
    description: 'A criança vê uma figura por vez e diz o que reconhece.',
  },
  {
    icon: Mic,
    title: 'Registrar a fala',
    description: 'O profissional grava a produção da criança para cada palavra.',
  },
  {
    icon: ClipboardCheck,
    title: 'Revisar a avaliação',
    description: 'O profissional confere as produções e valida o relatório.',
  },
];

const figures = [
  { icon: CarFront, label: 'Carro' },
  { icon: KeyRound, label: 'Chave' },
  { icon: Fish, label: 'Peixe' },
] as const;

function App() {
  const [demo, setDemo] = useState(false);
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const demoTrigger = useRef<HTMLButtonElement>(null);
  const previousView = useRef(false);
  const figure = figures[step];
  const Figure = figure?.icon;

  useEffect(() => {
    if (demo) {
      heading.current?.focus();
    } else if (previousView.current) {
      demoTrigger.current?.focus();
    }
    previousView.current = demo;
  }, [demo, step]);

  function openDemo() {
    setStep(0);
    setDemo(true);
  }

  function closeDemo() {
    setDemo(false);
  }

  function previousFigure() {
    if (step === 0) {
      closeDemo();
      return;
    }
    setStep(step - 1);
  }

  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="#inicio" onClick={closeDemo} aria-label="Fonema, início">
            <span className="brand-icon">
              <img src={monogram} alt="" width="29" height="29" />
            </span>
            <span>fonema</span>
          </a>
          {!demo && (
            <a className="header-link" href="#como-funciona">
              Como funciona
            </a>
          )}
          {demo && (
            <button className="header-link" type="button" onClick={closeDemo}>
              Voltar ao início
            </button>
          )}
        </div>
      </header>

      <main id="inicio" className="shell">
        {demo ? (
          <section className="demo surface" aria-labelledby="demo-title">
            <div className="demo-content">
              <p className="demo-label">Demonstração de nomeação</p>
              <h1 id="demo-title" ref={heading} tabIndex={-1}>
                {figure ? 'Que figura é esta?' : 'Demonstração concluída'}
              </h1>
              <p>Prévia com figuras de exemplo, sem gravação de áudio.</p>
              {figure && (
                <p className="demo-progress">
                  Figura {step + 1} de {figures.length}
                </p>
              )}
            </div>
            {figure && Figure && (
              <div className="figure" role="img" aria-label={figure.label}>
                <Figure aria-hidden="true" size={112} strokeWidth={1.25} />
              </div>
            )}
            <div className="demo-actions">
              {figure ? (
                <>
                  <button className="button secondary" type="button" onClick={previousFigure}>
                    <ArrowLeft aria-hidden="true" size={18} /> Voltar
                  </button>
                  <button
                    className="button primary"
                    type="button"
                    onClick={() => {
                      setStep(step + 1);
                    }}
                  >
                    {step === figures.length - 1 ? 'Concluir' : 'Próxima figura'}{' '}
                    <ArrowRight aria-hidden="true" size={18} />
                  </button>
                </>
              ) : (
                <>
                  <button className="button secondary" type="button" onClick={closeDemo}>
                    Voltar ao início
                  </button>
                  <button className="button primary" type="button" onClick={openDemo}>
                    Rever figuras <ArrowRight aria-hidden="true" size={18} />
                  </button>
                </>
              )}
            </div>
          </section>
        ) : (
          <>
            <section className="hero" aria-labelledby="overview-title">
              <div className="hero-copy">
                <h1 id="overview-title">Avaliação fonológica infantil</h1>
                <p>
                  Do teste de nomeação à revisão do relatório, em um só fluxo para fonoaudiólogos.
                </p>
                <button
                  ref={demoTrigger}
                  className="button primary"
                  type="button"
                  onClick={openDemo}
                >
                  <Play aria-hidden="true" size={18} /> Ver demonstração{' '}
                  <ArrowRight aria-hidden="true" className="trailing-arrow" size={18} />
                </button>
                <Link className="button secondary portal-link" to="/painel">
                  Acessar painel
                </Link>
              </div>
              <div className="brand-panel" aria-hidden="true">
                <img src={monogram} alt="" width="280" height="280" />
              </div>
            </section>

            <section className="workflow" id="como-funciona" aria-labelledby="workflow-title">
              <h2 id="workflow-title">Como funciona</h2>
              <ol className="workflow-list">
                {workflow.map(({ icon: Icon, title, description }) => (
                  <li key={title} className="surface">
                    <span className="workflow-icon">
                      <Icon aria-hidden="true" size={22} strokeWidth={1.7} />
                    </span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </main>
    </>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Elemento raiz do painel ausente.');

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense
        fallback={
          <main className="shell">
            <p role="status">Carregando painel…</p>
          </main>
        }
      >
        <Routes>
          <Route path="/painel/*" element={<Clinica />} />
          <Route path="*" element={<App />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
