import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { request } from '../data/client.js';
import { states } from '../data/catalog.js';
import { placeOptions } from '../data/legendaSearch.js';

export default function LegendaLocationSearch({ scope, label, onChoose }) {
  const id = useId(),
    input = useRef(null);
  const [query, setQuery] = useState(scope.uf ? label : ''),
    [open, setOpen] = useState(false),
    [active, setActive] = useState(-1),
    [towns, setTowns] = useState([]),
    [loading, setLoading] = useState(false),
    [failed, setFailed] = useState(false);
  const search = query === label ? '' : query.trim();
  useEffect(() => {
    setQuery(scope.uf ? label : '');
    setOpen(false);
    setActive(-1);
  }, [label, scope.cargo]);
  useEffect(() => {
    const controller = new AbortController();
    setTowns([]);
    setFailed(false);
    setLoading(false);
    if (!open || scope.cargo !== 'VEREADOR' || search.length < 2) return;
    setLoading(true);
    const timer = setTimeout(
      () =>
        request('/municipios?' + new URLSearchParams({ search, limit: 30 }), {
          signal: controller.signal,
          timeout: 15000,
        })
          .then((rows) => setTowns(rows))
          .catch(() => {
            if (!controller.signal.aborted) setFailed(true);
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false);
          }),
      250,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, scope.cargo, open]);
  const options = useMemo(
    () => placeOptions(states, towns, search, scope.cargo),
    [towns, search, scope.cargo],
  );
  const close = () => {
    setOpen(false);
    setQuery(scope.uf ? label : '');
    setActive(-1);
  };
  const choose = (option) => {
    onChoose({ uf: option.uf, municipio: option.municipio, municipioNome: option.municipioNome });
    setQuery(option.uf ? option.label : '');
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  };
  return (
    <div
      className="vl-location-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <label htmlFor={id + '-input'}>Estado ou município</label>
      <div className="vl-search-field">
        <input
          ref={input}
          id={id + '-input'}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-controls={id + '-list'}
          aria-expanded={open}
          aria-activedescendant={
            open && active >= 0 && options[active] ? id + '-' + active : undefined
          }
          placeholder={scope.uf ? 'Buscar estado ou município' : 'Seis estados disponíveis'}
          autoComplete="off"
          value={query}
          onFocus={(e) => {
            setOpen(true);
            if (query === label) e.currentTarget.select();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              setActive((i) =>
                Math.max(0, Math.min(options.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))),
              );
            }
            if (e.key === 'Enter' && open && (options[active] || options.length === 1)) {
              e.preventDefault();
              choose(options[active] || options[0]);
            }
          }}
        />
        {scope.uf && (
          <button
            type="button"
            className="vl-clear-place"
            onClick={() => {
              onChoose({ uf: '', municipio: '', municipioNome: '' });
              setQuery('');
              setOpen(false);
            }}
          >
            Limpar
          </button>
        )}
      </div>
      {open && (
        <div className="vl-search-popover">
          <div id={id + '-list'} role="listbox" aria-label="Locais disponíveis">
            {options.map((option, i) => (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                id={id + '-' + i}
                aria-selected={i === active}
                key={option.key}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option)}
              >
                <span>{option.label}</span>
                <small>{option.type}</small>
              </button>
            ))}
          </div>
          <div className="vl-search-status" role="status">
            {loading
              ? 'Buscando municípios…'
              : failed
                ? 'Busca municipal indisponível. Tente outro nome ou escolha um estado.'
                : !options.length
                  ? 'Nenhum local encontrado.'
                  : scope.cargo === 'VEREADOR' && search.length < 2
                    ? 'Digite ao menos duas letras para buscar municípios.'
                    : scope.cargo !== 'VEREADOR'
                      ? 'Para deputados, escolha um estado.'
                      : `${options.length} locais encontrados.`}
          </div>
        </div>
      )}
    </div>
  );
}
