import { useState } from 'react';
import useStateShapes from '../brasil/useStateShapes.js';
import { MAP_W, MAP_H } from '../brasil/useMunicipalShapes.js';
import { fmt, intensity, UF_CODE } from './schoolInsights.js';

const fill = (t) =>
  t == null ? 'url(#sj-nodata)' : `color-mix(in srgb, #174a8b ${Math.round(12 + 88 * t)}%, #f1e8d2)`;

export default function SchoolMap({ data, scope, onPickUf }) {
  const { shapes, error } = useStateShapes();
  const [hover, setHover] = useState(null);
  const ufs = data.ufs || [];
  const byCode = new Map(ufs.map((u) => [UF_CODE[u.uf], u]));
  const valid = ufs.filter((u) => u.diferenca != null);
  const max = Math.max(0, ...valid.map((u) => u.diferenca));
  const ranked = [...valid].sort((a, b) => b.diferenca - a.diferenca);
  const info = hover ? byCode.get(hover) : null;

  return (
    <section className="vj-block" id="sj-mapa">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">ONDE É MAIOR</span>
          <h3>A diferença de diploma, estado por estado</h3>
        </div>
        <small className="vj-hint">Clique em um estado para filtrar a página por ele</small>
      </header>
      {scope.uf ? (
        <p className="vj-status" role="status">
          A página está filtrada por {scope.uf}.
          <button type="button" onClick={() => onPickUf('')}>
            Ver todos os estados
          </button>
        </p>
      ) : error ? (
        <p className="vj-status is-error" role="alert">
          Não foi possível carregar o mapa.
        </p>
      ) : (
        <div className="vj-two-col-wide">
          <div className="vj-wall-board wj-board sj-map" aria-busy={!shapes}>
            {!shapes && <p className="vj-hint">Desenhando os estados…</p>}
            {shapes && (
              <svg
                viewBox={`0 0 ${MAP_W} ${MAP_H}`}
                role="img"
                aria-label="Mapa do Brasil colorido pela diferença entre a parcela de candidatos e de eleitores com diploma, por estado."
                onMouseLeave={() => setHover(null)}
              >
                <defs>
                  <pattern id="sj-nodata" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="8" height="8" fill="#ece4cf" />
                    <line x1="0" y1="0" x2="0" y2="8" stroke="#c9bda3" strokeWidth="2" />
                  </pattern>
                </defs>
                {shapes.map((s) => {
                  const u = byCode.get(s.code);
                  const selected = hover === s.code;
                  return (
                    <path
                      key={s.code}
                      d={s.d}
                      fill={fill(intensity(u?.diferenca, max))}
                      stroke={selected ? '#172b2a' : '#fffdf8'}
                      strokeWidth={selected ? 2 : 1}
                      className={u ? 'sj-uf' : 'sj-uf is-empty'}
                      onMouseEnter={() => setHover(s.code)}
                      onClick={() => {
                        const found = ufs.find((item) => UF_CODE[item.uf] === s.code);
                        if (found) onPickUf(found.uf);
                      }}
                    />
                  );
                })}
              </svg>
            )}
            <div className="sj-legend" aria-hidden="true">
              <span>menor diferença</span>
              <i />
              <span>maior ({fmt(max, 0)} pontos)</span>
              <b>listrado = poucos candidatos</b>
            </div>
          </div>
          <aside className="vj-side-card" aria-live="polite">
            <span className="vj-kicker">{info ? info.uf : 'Maiores diferenças'}</span>
            {info ? (
              <>
                <h4 className="wj-side-title">
                  {info.diferenca != null ? (
                    <>
                      <em>+{fmt(info.diferenca)}</em> pontos
                    </>
                  ) : (
                    'Poucos candidatos'
                  )}
                </h4>
                <p className="vj-hint">
                  Eleitores com diploma: {fmt(info.x)}% · candidatos: {fmt(info.y)}%
                </p>
                <p className="vj-hint">
                  {fmt(info.municipios, 0)} municípios e {fmt(info.candidatos, 0)} candidatos na base
                  {info.poucos_candidatos ? '. Poucos para comparar.' : '.'}
                </p>
              </>
            ) : (
              <>
                <h4 className="wj-side-title">
                  {ranked[0] ? (
                    <>
                      {ranked[0].uf} lidera: <em>+{fmt(ranked[0].diferenca, 0)}</em>
                    </>
                  ) : (
                    'Sem dados'
                  )}
                </h4>
                <ul className="sj-list">
                  {ranked.slice(0, 5).map((u) => (
                    <li key={u.uf}>
                      <strong>{u.uf}</strong>
                      <span>+{fmt(u.diferenca)} pontos · {fmt(u.candidatos, 0)} candidatos</span>
                    </li>
                  ))}
                </ul>
                <p className="vj-hint">Passe o mouse sobre um estado para ver os números.</p>
              </>
            )}
            <p className="vj-hint">
              Diferença = % de candidatos com diploma menos % de eleitores com diploma. Cada estado
              soma só os municípios que têm perfil do eleitorado na base.
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}
