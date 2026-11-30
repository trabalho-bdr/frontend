import { useEffect, useMemo, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import { loadMeshes } from './api.js';

export const MAP_W = 760,
  MAP_H = 720;

// Caminhos SVG dos municípios (malha IBGE) para as UFs visíveis; `null` = Brasil inteiro.
export default function useMunicipalShapes(visibleUfs = null) {
  const [geo, setGeo] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    loadMeshes()
      .then(([mun, ufs]) => alive && setGeo({ mun, ufs }))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, []);
  const shapes = useMemo(() => {
    if (!geo) return null;
    const visible = (code) => !visibleUfs || visibleUfs.has(code);
    const features = feature(geo.mun, geo.mun.objects.BRMU).features.filter((f) =>
      visible(f.properties.codarea.slice(0, 2)),
    );
    const path = geoPath(
      geoMercator().fitExtent(
        [
          [8, 8],
          [MAP_W - 8, MAP_H - 8],
        ],
        { type: 'FeatureCollection', features },
      ),
    );
    const borders = path(
      mesh(
        geo.ufs,
        geo.ufs.objects.BRUF,
        (a, b) => visible(a.properties.codarea) || visible(b.properties.codarea),
      ),
    );
    return {
      municipios: features.map((f) => ({ id: f.properties.codarea, d: path(f) })),
      borders,
    };
  }, [geo, visibleUfs]);
  return { shapes, error };
}
