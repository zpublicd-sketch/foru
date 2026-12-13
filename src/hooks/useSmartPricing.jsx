import { useMemo } from 'react';
import { computeSmartPricing } from '../utils/loopaLogic';

export function useSmartPricing({ retailValueMad, category, condition }) {
  return useMemo(
    () => computeSmartPricing({ retailValueMad, category, condition }),
    [retailValueMad, category, condition]
  );
}
