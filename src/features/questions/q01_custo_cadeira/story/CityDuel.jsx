import { useId, useState } from 'react';
import SearchSelect from '../../../../catalog/SearchSelect.jsx';
import { int, knotPosition, money, pct, share } from './costStory.js';

const KNOT_PATH =
  'M 0 26 C 12 26, 16 41, 32 41 C 47 41, 52 27, 46 16 C 41 8, 27 8, 22 17 C 17 25, 25 27, 37 26 C 48 26, 58 26, 72 26';
const KNOT_OVER_LEFT = 'M 5 26 C 12 26, 16 37, 26 40.5';
const KNOT_OVER_RIGHT = 'M 36 26 C 45 26, 54 26, 64 26';

function RopeKnot({ position }) {
  const gradId = useId();
  const active = position !== null;
  const clamped = active ? Math.min(95, Math.max(5, position)) : 50;
  return (
    <span className={`cs-rope-knot ${active ? '' : 'is-idle'}`} style={{ left: `${clamped}%` }}>
      <svg viewBox="0 0 72 52" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cfa96e" />
            <stop offset="52%" stopColor="#9b7842" />
            <stop offset="100%" stopColor="#6b4e26" />
          </linearGradient>
        </defs>
        <path
          d={KNOT_PATH}
          fill="none"
          stroke="#2b2924"
          strokeWidth="13.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={KNOT_PATH}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="9.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <path
          d={KNOT_OVER_LEFT}
          fill="none"
          stroke="#2b2924"
          strokeWidth="13.8"
          strokeLinecap="butt"
        />
        <path
          d={KNOT_OVER_LEFT}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="9.2"
          strokeLinecap="round"
        />

        <path
          d={KNOT_OVER_RIGHT}
          fill="none"
          stroke="#2b2924"
          strokeWidth="13.8"
          strokeLinecap="butt"
        />
        <path
          d={KNOT_OVER_RIGHT}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="9.2"
          strokeLinecap="round"
        />

        <g stroke="#4c3618" strokeWidth="1.3" strokeLinecap="round" opacity="0.72">
          <path d="M 27 9.5 L 31 14" />
          <path d="M 35 8.8 L 39 13.5" />
          <path d="M 43 12 L 46 17" />
          <path d="M 14 30 L 19 33" />
          <path d="M 22 37 L 27 40" />
          <path d="M 33 39 L 38 42" />
          <path d="M 29 24 L 34 28.5" />
          <path d="M 42 23.8 L 47 28.2" />
        </g>
      </svg>
    </span>
  );
}

export default function CityDuel({ cities, municipality, statewide = false }) {
  const cityId = (city) => `${city.uf}:${city.id}`;
  const [left, setLeft] = useState(() =>
    cityId(cities.find((city) => String(city.id) === municipality) || cities[0]),
  );
  const [right, setRight] = useState(() => cityId(cities.find((city) => cityId(city) !== left)));
  const a = cities.find((city) => cityId(city) === left);
  const b = cities.find((city) => cityId(city) === right);
  const options = cities.map((city) => ({
    value: cityId(city),
    label: statewide ? city.uf : `${city.nome} · ${city.uf}`,
  }));
  const position = knotPosition(a.valor, b.valor);

  return (
    <div className="cs-duel">
      <p className="cs-note">
        Escolha {statewide ? 'dois estados' : 'duas cidades'} para medir forças no cabo de guerra: o
        marcador puxa a corda para o lugar onde conquistar cada cadeira saiu mais caro na soma da
        disputa.
        {municipality &&
          (statewide
            ? ' A comparação busca outros estados do acervo mantendo o mesmo ano, cargo e partido.'
            : ' A comparação busca outras cidades da mesma UF mantendo o ano, cargo e partido.')}
      </p>
      <div className="cs-duel-pick">
        <SearchSelect
          label={statewide ? 'UF A' : 'Cidade A'}
          value={left}
          options={options.filter((option) => option.value !== right)}
          onChange={setLeft}
        />
        <SearchSelect
          label={statewide ? 'UF B' : 'Cidade B'}
          value={right}
          options={options.filter((option) => option.value !== left)}
          onChange={setRight}
        />
      </div>
      <div className="cs-rope" aria-hidden="true">
        <span>{a.nome}</span>
        <div className="cs-rope-line">
          <RopeKnot position={position} />
        </div>
        <span>{b.nome}</span>
      </div>
      <p className="cs-note" role="status">
        {position === null
          ? 'Não é possível comparar quando um dos lados não tem eleitos ou gastos informados.'
          : position === 50
            ? 'Empate exato: os dois lados tiveram o mesmo custo coletivo por cadeira.'
            : `A corda pende para ${position < 50 ? a.nome : b.nome}, onde a disputa movimentou mais dinheiro por vaga eleita.`}
      </p>
      <div className="cs-city-stats">
        {[a, b].map((city) => (
          <div key={cityId(city)}>
            <h3>{statewide ? city.uf : `${city.nome} · ${city.uf}`}</h3>
            <dl>
              <dt>Total gasto na disputa</dt>
              <dd>{money(city.total)}</dd>
              <dt>Candidaturas na corrida</dt>
              <dd>{int(city.candidaturas)}</dd>
              <dt>Cadeiras preenchidas</dt>
              <dd>{int(city.eleitos)}</dd>
              <dt>Custo coletivo por cadeira</dt>
              <dd>{money(city.valor)}</dd>
              <dt>Campanhas com gasto informado</dt>
              <dd>{pct(share(city.com_valor, city.candidaturas))}</dd>
            </dl>
          </div>
        ))}
      </div>
      <p className="cs-note">
        Valores declarados na época (reais nominais). Vale reparar na cobertura: em cidades pequenas
        ou com poucos eleitos, basta uma única campanha cara para puxar o custo por cadeira lá para
        cima.
      </p>
    </div>
  );
}
