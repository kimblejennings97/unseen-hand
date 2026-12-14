import { feature, neighbors } from 'topojson-client';
import { geoArea, geoCentroid } from 'd3-geo';
import type { Feature, Geometry, Polygon, MultiPolygon } from 'geojson';
import topo from 'world-atlas/countries-50m.json';
import { NATIONS, DEPENDENCIES } from '../data/nations';

export interface Territory {
  key: string; name: string; iso?: string; feature: Feature<Geometry>; centroid: [number, number]; area: number; neighbors: string[]; homeOf: string;
}

export const TERRITORIES: Territory[] = [];
export const TERR: Record<string, Territory> = {};

const isoToCode: Record<string, string> = {};
NATIONS.forEach(n => (isoToCode[n.iso] = n.code));

export function minorCode(t: { name: string }) {
  return 'M_' + t.name.replace(/[^A-Za-z]/g, '').slice(0, 14).toUpperCase();
}

(function build() {
  const t: any = topo;
  const geoms = t.objects.countries.geometries;
  const fc: any = feature(t, t.objects.countries);
  const nb = neighbors(geoms);
  const keys: string[] = [];
  const seen = new Set<string>();
  geoms.forEach((g: any, i: number) => {
    let key = g.id ?? g.properties.name;
    if (seen.has(key)) key = key + '-' + g.properties.name;
    seen.add(key);
    keys.push(key);
  });
  geoms.forEach((g: any, i: number) => {
    const name = g.properties.name as string;
    if (name === 'Antarctica') return;
    const f = fc.features[i] as Feature<Geometry>;
    // centroid of largest polygon for label placement
    let centroid = geoCentroid(f as any) as [number, number];
    if (f.geometry.type === 'MultiPolygon') {
      let best = 0;
      (f.geometry as MultiPolygon).coordinates.forEach(coords => {
        const poly: Polygon = { type: 'Polygon', coordinates: coords };
        const a = geoArea(poly as any);
        if (a > best) { best = a; centroid = geoCentroid(poly as any) as [number, number]; }
      });
    }
    let home = (g.id && isoToCode[g.id] && !(keys[i].includes('-'))) ? isoToCode[g.id] : DEPENDENCIES[name];
    const terr: Territory = {
      key: keys[i], name, iso: g.id, feature: f, centroid, area: geoArea(f as any), neighbors: nb[i].map((j: number) => keys[j]), homeOf: '',
    };
    terr.homeOf = home || minorCode(terr);
    TERRITORIES.push(terr);
    TERR[terr.key] = terr;
  });
  // filter neighbor links to Antarctica
  TERRITORIES.forEach(tr => (tr.neighbors = tr.neighbors.filter(k => TERR[k])));
})();

export const ANTARCTICA: Feature<Geometry> | undefined = (() => {
  const t: any = topo;
  const fc: any = feature(t, t.objects.countries);
  return fc.features.find((f: any) => f.properties.name === 'Antarctica');
})();

export function distKm(a: [number, number], b: [number, number]) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
