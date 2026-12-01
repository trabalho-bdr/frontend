import { money, realChange, tagsFor } from './costStory.js';
import { useInView } from './useInView.js';

function Sheets({ scale }) {
  if (!scale) return null;
  return (
    <svg className="cs-sheets" viewBox={`0 0 ${(Math.ceil(scale.full + (scale.partial ? 1 : 0))) * 12 + 2} 18`} role="img" aria-label={`Cada folha vale ${scale.unit} salário${scale.unit > 1 ? 's' : ''} mínimo${scale.unit > 1 ? 's' : ''}`}>
      {Array.from({ length: scale.full }, (_, i) => (
        <rect key={i} x={1 + i * 12} y="1" width="9" height="16" rx="1.5" />
      ))}
      {scale.partial > 0.05 && <rect x={1 + scale.full * 12} y="1" width={9 * scale.partial} height="16" rx="1.5" />}
    </svg>
  );
}

export default function PriceTags({ track, rows, inflation }) {
  const [ref, seen] = useInView();
  const tags = tagsFor(track, rows, inflation);
  const oks = tags.filter((t) => t.status === 'ok');
  return (
    <div ref={ref} className={'cs-tags' + (seen ? ' is-in' : '')}>
      <ul className="cs-tag-row">
        {tags.map((t, i) => (
          <li key={t.ano} className={'cs-tag' + (t.status === 'pending' ? ' is-pending' : '')} style={{ '--i': i }}>
            <span className="cs-tag-year">{t.ano}</span>
            {t.status === 'pending' ? (
              <p>Ainda não apurado. A despesa desta eleição não está no acervo.</p>
            ) : (
              <>
                <s>{money(t.nominal)}</s>
                <b>{t.real != null ? money(t.real) : money(t.nominal)}</b>
                <small>{t.real != null ? 'em reais de 2024' : 'nominal, sem fator de correção'}</small>
                {t.wages != null && (
                  <span className="cs-wage">
                    ≈ {Math.round(t.wages).toLocaleString('pt-BR')} salários mínimos de {t.ano}
                    <Sheets scale={t.scale} />
                    {t.scale && <em>cada folha = {t.scale.unit.toLocaleString('pt-BR')}</em>}
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {oks.length > 1 && <p className="cs-change">{realChange(oks[0], oks.at(-1))}</p>}
    </div>
  );
}
