// Fill paths when GLB assets are copied into public/models.
export interface ModelAsset {
  url: string | null;
  scale: number;
}
export const assets = {
  logo: { url: null, scale: 1 },
  planet: { url: null, scale: 1 },
  instagram: { url: null, scale: 1 },
} satisfies Record<string, ModelAsset>;

