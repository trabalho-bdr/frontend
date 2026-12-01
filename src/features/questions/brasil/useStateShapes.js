import { useEffect, useMemo, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { loadMeshes } from './api.js';
import { MAP_W, MAP_H } from './useMunicipalShapes.js';

// Caminhos SVG das 27 UFs (malha IBGE); `codarea` é o código IBGE de 2 dígitos.
export default function useStateShapes() {
  const [ufs, setUfs] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    loadMeshes()
      .then(([, mesh]) => alive && setUfs(mesh))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, []);
  const shapes = useMemo(() => {
    if (!ufs) return null;
    const collection = feature(ufs, ufs.objects.BRUF);
    const path = geoPath(
      geoMercator().fitExtent(
        [
          [8, 8],
          [MAP_W - 8, MAP_H - 8],
        ],
        collection,
      ),
    );
    return collection.features.map((f) => ({
      code: String(f.properties.codarea),
      d: path(f),
      center: path.centroid(f),
    }));
  }, [ufs]);
  return { shapes, error };
}
