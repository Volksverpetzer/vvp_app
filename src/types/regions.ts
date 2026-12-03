export type Region = {
  region: string;
  name: string;
  /** Per-capita value of the selected metric (views or shares) */
  value?: number;
};

export type RegionsByCode = Record<string, Region>;
