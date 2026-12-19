export interface ScsNeighborhood {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export const SCS_NEIGHBORHOODS: readonly ScsNeighborhood[] = [
  { id: 'centro', name: 'Centro', latitude: -23.6229, longitude: -46.5548 },
  { id: 'santa-paula', name: 'Santa Paula', latitude: -23.6168, longitude: -46.5653 },
  { id: 'barcelona', name: 'Barcelona', latitude: -23.6195, longitude: -46.5441 },
  { id: 'santo-antonio', name: 'Santo Antônio', latitude: -23.6143, longitude: -46.5712 },
  { id: 'fundacao', name: 'Fundação', latitude: -23.6078, longitude: -46.5705 },
  { id: 'olimpico', name: 'Olímpico', latitude: -23.6288, longitude: -46.5535 },
] as const;

const MATCH_TOLERANCE_DEG = 0.003;

export function findMatchingNeighborhood(
  latitude: number | null | undefined,
  longitude: number | null | undefined
): ScsNeighborhood | null {
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }

  for (const neighborhood of SCS_NEIGHBORHOODS) {
    if (
      Math.abs(neighborhood.latitude - latitude) <= MATCH_TOLERANCE_DEG &&
      Math.abs(neighborhood.longitude - longitude) <= MATCH_TOLERANCE_DEG
    ) {
      return neighborhood;
    }
  }

  return null;
}

export function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}
