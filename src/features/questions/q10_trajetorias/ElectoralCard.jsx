import Portrait from '../../../catalog/Portrait.jsx';

export default function ElectoralCard({ person, position, active }) {
  return (
    <article className="q10-electoral-card" data-position={position} aria-hidden={!active}>
      <div className="q10-card-folio">
        <span>FICHA ELEITORAL</span>
        <span>ACERVO 10</span>
      </div>
      <div className="q10-card-portrait">
        <Portrait name={person.name} url={person.foto_url} photoYear={person.foto_ano} large />
      </div>
      <div className="q10-card-text">
        <span className="q10-card-tag">{person.tag}</span>
        <h3>{person.name}</h3>
        <p>
          {[person.ultimo_cargo, person.ultima_sigla, person.ultima_uf].filter(Boolean).join(' · ')}
        </p>
        <dl>
          {[
            ['Primeiro registro', person.primeiro_registro],
            ['Último registro', person.ultimo_registro],
            ['Eleições observadas', person.elections],
            ['Vitórias registradas', person.vitorias],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}
