import { useState } from 'react';
import SearchSelect from '../../../../catalog/SearchSelect.jsx';
import { amount, int, knotPosition, money, pct, share } from './costStory.js';

export default function CityDuel({ cities, factor, unit, municipality, statewide = false }) {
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
  const position = knotPosition(amount(a.valor, factor), amount(b.valor, factor));

  return (
    <div className="cs-duel">
      {municipality && (
        <p className="cs-note">
          {statewide
            ? 'Esta comparação amplia o recorte para outras UFs do acervo, mantendo ano, cargo e partido.'
            : 'Esta comparação inclui outras cidades da UF, mantendo ano, cargo e partido.'}
        </p>
      )}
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
          {position !== null && <i style={{ left: `${position}%` }} />}
        </div>
        <span>{b.nome}</span>
      </div>
      <p className="cs-note" role="status">
        {position === null
          ? 'A relação fica indisponível quando falta custo agregado ou correção monetária.'
          : position === 50
            ? 'Os custos agregados são iguais. O nó fica no centro.'
            : `O nó indica o maior custo observado, em ${position < 50 ? a.nome : b.nome}.`}
      </p>
      <div className="cs-city-stats">
        {[a, b].map((city) => (
          <div key={cityId(city)}>
            <h3>{statewide ? city.uf : `${city.nome} · ${city.uf}`}</h3>
            <dl>
              <dt>Despesas conhecidas</dt>
              <dd>{money(amount(city.total, factor))}</dd>
              <dt>Candidaturas</dt>
              <dd>{int(city.candidaturas)}</dd>
              <dt>Eleitos registrados</dt>
              <dd>{int(city.eleitos)}</dd>
              <dt>Custo por eleito</dt>
              <dd>{money(amount(city.valor, factor))}</dd>
              <dt>Cobertura financeira</dt>
              <dd>{pct(share(city.com_valor, city.candidaturas))}</dd>
            </dl>
          </div>
        ))}
      </div>
      <p className="cs-note">
        {unit}. Diferenças de cobertura afetam a comparação. Recortes com poucos eleitos são mais
        sensíveis às despesas de uma única candidatura.
      </p>
    </div>
  );
}
