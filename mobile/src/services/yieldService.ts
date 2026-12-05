import { apiClient, ensureBackendAwake } from './api';
import { YieldPredictionInput, YieldPredictionResult } from '../types';

const SOIL_LABELS: Record<YieldPredictionInput['soilType'], string> = {
  black: 'Black Soil',
  alluvial: 'Alluvial Soil',
  red: 'Red Soil',
  sandy: 'Sandy Soil',
  clay: 'Clay Soil',
};

const MSP_PER_QUINTAL: Record<string, number> = {
  tomato: 1200,
  rice: 2183,
  wheat: 2275,
  cotton: 6620,
  potato: 900,
  maize: 2090,
  soybean: 4600,
  sugarcane: 315,
};

function capFirst(val: string): string {
  return val ? val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() : '';
}

export const yieldService = {
  predictYield: async (input: YieldPredictionInput): Promise<YieldPredictionResult> => {
    await ensureBackendAwake(25000);

    const areaHectares = Math.max(0.05, Math.round(input.areaAcres * 0.404686 * 100) / 100);
    const payload = {
      crop: capFirst(input.crop),
      district: input.district.trim() || 'Pune',
      season: capFirst(input.season),
      area_hectares: areaHectares,
      soil_type: SOIL_LABELS[input.soilType] || 'Black Soil',
      irrigation: input.irrigation !== 'rainfed',
    };

    const res = await apiClient.post<any>('/yield/predict', payload, { timeout: 25000 });
    const d = res.data;

    // Support direct camelCase response if returned, otherwise map snake_case YieldResponse
    if (typeof d?.estimatedYieldPerAcre === 'number') {
      return d as YieldPredictionResult;
    }

    const kgPerHa = Number(d?.predicted_yield_kg_per_hectare || 0);
    const totalKg = Number(d?.predicted_total_production_kg || 0);
    const lowKg = Number(d?.prediction_range_low || totalKg * 0.88);
    const highKg = Number(d?.prediction_range_high || totalKg * 1.12);
    const histBenchKgHa = Number(
      d?.influencing_factors?.historical_benchmark_yield || kgPerHa * 0.9
    );

    // 1 acre = 0.404686 ha, 1 quintal = 100 kg
    const estimatedYieldPerAcre = Math.round(((kgPerHa * 0.404686) / 100) * 10) / 10;
    const totalEstimatedYield = Math.round((totalKg / 100) * 10) / 10;
    const rangeMin = Math.round((lowKg / 100) * 10) / 10;
    const rangeMax = Math.round((highKg / 100) * 10) / 10;
    const historicalAveragePerAcre = Math.round(((histBenchKgHa * 0.404686) / 100) * 10) / 10;

    const msp = MSP_PER_QUINTAL[input.crop] || 2000;
    const projectedRevenueInr = Math.round(totalEstimatedYield * msp);

    const rawRisks = Array.isArray(d?.risk_factors) ? d.risk_factors : [];
    const riskFactors: string[] = rawRisks.map((rf: any) => {
      if (typeof rf === 'string') return rf;
      const factor = rf?.factor ? `${rf.factor}: ` : '';
      const desc = rf?.description || '';
      const mit = rf?.mitigation_strategy ? ` (${rf.mitigation_strategy})` : '';
      return `${factor}${desc}${mit}`.trim();
    });

    return {
      estimatedYieldPerAcre,
      totalEstimatedYield,
      rangeMin,
      rangeMax,
      unit: 'Quintals',
      riskFactors,
      projectedRevenueInr,
      historicalAveragePerAcre,
    };
  },
};
