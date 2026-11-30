import useCloudQuery from './useCloudQuery.js';
import { modes } from './moneyDistribution.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const contracted = (value) => (value == null ? 'Não informado' : money.format(value));
export const integer = new Intl.NumberFormat('pt-BR');

export function CloudPager({ page, total, size, setPage, label }) {
  if (total <= size) return null;
  return (
    <nav className="q9-cloud-pager" aria-label={label}>
      <button type="button" disabled={!page} onClick={() => setPage(page - 1)}>
        Anterior
      </button>
      <span>
        Página {page + 1} de {Math.ceil(total / size)}
      </span>
      <button type="button" disabled={(page + 1) * size >= total} onClick={() => setPage(page + 1)}>
        Próxima
      </button>
    </nav>
  );
}

export default function CloudEvidence({ term, params, scope, page, setPage, onGo }) {
  const query = new URLSearchParams(params);
  query.set('termo', term.id);
  query.set('pagina', page);
  const result = useCloudQuery(query.toString());
  return (
    <section className="q9-cloud-evidence" aria-labelledby="q9-cloud-selected">
      <h3 id="q9-cloud-selected">{term.termo}</h3>
      <p>
        {[
          scope.ano,
          scope.cargo,
          scope.uf || 'Seis UFs do acervo',
          scope.municipioId ? 'Município selecionado' : '',
          scope.partido,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <dl className="q9-cloud-facts">
        <div>
          <dt>Lançamentos</dt>
          <dd>{integer.format(term.registros)}</dd>
        </div>
        <div>
          <dt>Valor contratado informado</dt>
          <dd>{contracted(term.valor)}</dd>
        </div>
        <div>
          <dt>Candidaturas distintas</dt>
          <dd>{integer.format(term.candidaturas)}</dd>
        </div>
      </dl>
      {term.sem_valor > 0 && (
        <p>{integer.format(term.sem_valor)} lançamento(s) sem valor informado.</p>
      )}
      <ul className="q9-cloud-modalities" aria-label="Lançamentos por modalidade">
        {Object.entries(term.modalidades)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([id, count]) => (
            <li key={id} data-mode={id}>
              {modes[id].label}: {integer.format(count)}
            </li>
          ))}
      </ul>
      <h4>Descrições originais e lançamentos</h4>
      {result.status === 'loading' && <p role="status">Carregando lançamentos…</p>}
      {result.status === 'error' && (
        <p role="status">
          Não foi possível carregar os lançamentos.{' '}
          <button type="button" onClick={result.retry}>
            Tentar novamente
          </button>
        </p>
      )}
      {result.status === 'ready' && (
        <ul className="q9-cloud-records">
          {result.lancamentos.map((row) => (
            <li key={row.id_despesa}>
              <strong>{row.descricao}</strong>
              <span>
                {contracted(row.valor)} · {modes[row.modalidade].label}
              </span>
              <small>
                {[
                  row.candidatura,
                  row.partido,
                  row.municipio || row.uf,
                  scope.ano,
                  'Lançamento ' + row.id_despesa,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
              {row.id_candidatura && onGo && (
                <button
                  type="button"
                  onClick={() =>
                    onGo('campanhas', 'candidatura', 'dinheiro', {
                      candidaturaId: row.id_candidatura,
                      pessoaId: '',
                    })
                  }
                >
                  Abrir prestação de contas →
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <CloudPager
        page={page}
        total={term.registros}
        size={8}
        setPage={setPage}
        label="Paginação dos lançamentos"
      />
    </section>
  );
}
