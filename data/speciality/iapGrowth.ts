
export interface GrowthDataPoint {
  ageMonths: number;
  p3: number;
  p15: number;
  p50: number;
  p85: number;
  p97: number;
}

export const IAP_WEIGHT_BOYS_0_5: GrowthDataPoint[] = [
  { ageMonths: 0, p3: 2.5, p15: 2.9, p50: 3.3, p85: 3.9, p97: 4.4 },
  { ageMonths: 3, p3: 5.0, p15: 5.7, p50: 6.4, p85: 7.2, p97: 8.0 },
  { ageMonths: 6, p3: 6.4, p15: 7.1, p50: 7.9, p85: 8.8, p97: 9.7 },
  { ageMonths: 9, p3: 7.1, p15: 8.0, p50: 8.9, p85: 9.9, p97: 11.0 },
  { ageMonths: 12, p3: 7.7, p15: 8.6, p50: 9.6, p85: 10.8, p97: 12.0 },
  { ageMonths: 18, p3: 8.8, p15: 9.8, p50: 10.9, p85: 12.2, p97: 13.7 },
  { ageMonths: 24, p3: 9.7, p15: 10.8, p50: 12.2, p85: 13.6, p97: 15.3 },
  { ageMonths: 30, p3: 10.5, p15: 11.8, p50: 13.3, p85: 15.0, p97: 16.9 },
  { ageMonths: 36, p3: 11.3, p15: 12.7, p50: 14.3, p85: 16.2, p97: 18.3 },
  { ageMonths: 42, p3: 12.0, p15: 13.6, p50: 15.3, p85: 17.4, p97: 19.7 },
  { ageMonths: 48, p3: 12.7, p15: 14.4, p50: 16.3, p85: 18.6, p97: 21.2 },
  { ageMonths: 54, p3: 13.4, p15: 15.2, p50: 17.3, p85: 19.8, p97: 22.7 },
  { ageMonths: 60, p3: 14.1, p15: 16.0, p50: 18.3, p85: 21.0, p97: 24.2 }
];

export const IAP_WEIGHT_GIRLS_0_5: GrowthDataPoint[] = [
  { ageMonths: 0, p3: 2.4, p15: 2.8, p50: 3.2, p85: 3.7, p97: 4.2 },
  { ageMonths: 3, p3: 4.5, p15: 5.2, p50: 5.8, p85: 6.6, p97: 7.5 },
  { ageMonths: 6, p3: 5.7, p15: 6.5, p50: 7.3, p85: 8.2, p97: 9.3 },
  { ageMonths: 9, p3: 6.5, p15: 7.3, p50: 8.2, p85: 9.3, p97: 10.5 },
  { ageMonths: 12, p3: 7.0, p15: 7.9, p50: 8.9, p85: 10.1, p97: 11.5 },
  { ageMonths: 18, p3: 8.1, p15: 9.1, p50: 10.2, p85: 11.6, p97: 13.2 },
  { ageMonths: 24, p3: 9.0, p15: 10.2, p50: 11.5, p85: 13.0, p97: 14.8 },
  { ageMonths: 30, p3: 9.9, p15: 11.2, p50: 12.7, p85: 14.4, p97: 16.5 },
  { ageMonths: 36, p3: 10.8, p15: 12.2, p50: 13.9, p85: 15.8, p97: 18.1 },
  { ageMonths: 42, p3: 11.6, p15: 13.1, p50: 15.0, p85: 17.1, p97: 19.7 },
  { ageMonths: 48, p3: 12.3, p15: 14.0, p50: 16.1, p85: 18.5, p97: 21.5 },
  { ageMonths: 54, p3: 13.0, p15: 14.9, p50: 17.2, p85: 19.9, p97: 23.2 },
  { ageMonths: 60, p3: 13.7, p15: 15.8, p50: 18.2, p85: 21.2, p97: 24.9 }
];

// --- 2.0 HEIGHT / LENGTH FOR AGE (0 to 60 Months) in cm ---
export const IAP_HEIGHT_BOYS_0_5: GrowthDataPoint[] = [
  { ageMonths: 0, p3: 46.1, p15: 48.0, p50: 49.9, p85: 51.8, p97: 53.7 },
  { ageMonths: 3, p3: 57.3, p15: 59.4, p50: 61.4, p85: 63.5, p97: 65.5 },
  { ageMonths: 6, p3: 63.3, p15: 65.5, p50: 67.6, p85: 69.8, p97: 71.9 },
  { ageMonths: 9, p3: 67.5, p15: 69.7, p50: 72.0, p85: 74.2, p97: 76.5 },
  { ageMonths: 12, p3: 71.0, p15: 73.4, p50: 75.7, p85: 78.1, p97: 80.5 },
  { ageMonths: 18, p3: 76.9, p15: 79.6, p50: 82.3, p85: 85.0, p97: 87.7 },
  { ageMonths: 24, p3: 81.7, p15: 84.8, p50: 87.8, p85: 90.9, p97: 93.9 },
  { ageMonths: 30, p3: 86.0, p15: 89.5, p50: 92.8, p85: 96.1, p97: 99.3 },
  { ageMonths: 36, p3: 89.9, p15: 93.6, p50: 97.2, p85: 100.8, p97: 104.3 },
  { ageMonths: 42, p3: 93.4, p15: 97.4, p50: 101.2, p85: 105.1, p97: 108.9 },
  { ageMonths: 48, p3: 96.6, p15: 100.9, p50: 105.0, p85: 109.1, p97: 113.2 },
  { ageMonths: 54, p3: 99.6, p15: 104.2, p50: 108.5, p85: 112.9, p97: 117.2 },
  { ageMonths: 60, p3: 102.5, p15: 107.3, p50: 111.8, p85: 116.4, p97: 121.0 }
];

export const IAP_HEIGHT_GIRLS_0_5: GrowthDataPoint[] = [
  { ageMonths: 0, p3: 45.4, p15: 47.3, p50: 49.1, p85: 51.0, p97: 52.9 },
  { ageMonths: 3, p3: 55.6, p15: 57.7, p50: 59.8, p85: 61.9, p97: 64.0 },
  { ageMonths: 6, p3: 61.2, p15: 63.5, p50: 65.7, p85: 68.0, p97: 70.3 },
  { ageMonths: 9, p3: 65.3, p15: 67.7, p50: 70.1, p85: 72.6, p97: 75.0 },
  { ageMonths: 12, p3: 68.9, p15: 71.4, p50: 74.0, p85: 76.6, p97: 79.2 },
  { ageMonths: 18, p3: 74.9, p15: 77.8, p50: 80.7, p85: 83.6, p97: 86.5 },
  { ageMonths: 24, p3: 80.0, p15: 83.2, p50: 86.4, p85: 89.6, p97: 92.8 },
  { ageMonths: 30, p3: 84.4, p15: 87.9, p50: 91.4, p85: 94.9, p97: 98.3 },
  { ageMonths: 36, p3: 88.4, p15: 92.2, p50: 96.0, p85: 99.7, p97: 103.4 },
  { ageMonths: 42, p3: 91.9, p15: 96.0, p50: 100.0, p85: 104.0, p97: 108.0 },
  { ageMonths: 48, p3: 95.2, p15: 99.5, p50: 103.8, p85: 108.0, p97: 112.2 },
  { ageMonths: 54, p3: 98.2, p15: 102.8, p50: 107.3, p85: 111.7, p97: 116.1 },
  { ageMonths: 60, p3: 101.0, p15: 105.8, p50: 110.5, p85: 115.1, p97: 119.8 }
];

// --- 3.0 HEAD CIRCUMFERENCE FOR AGE (0 to 36 Months) in cm ---
export const IAP_HEAD_CIRC_BOYS: GrowthDataPoint[] = [
  { ageMonths: 0, p3: 32.1, p15: 33.3, p50: 34.5, p85: 35.7, p97: 36.9 },
  { ageMonths: 3, p3: 38.3, p15: 39.5, p50: 40.5, p85: 41.7, p97: 42.9 },
  { ageMonths: 6, p3: 41.2, p15: 42.4, p50: 43.3, p85: 44.5, p97: 45.7 },
  { ageMonths: 9, p3: 43.0, p15: 44.1, p50: 45.0, p85: 46.1, p97: 47.3 },
  { ageMonths: 12, p3: 44.2, p15: 45.3, p50: 46.1, p85: 47.3, p97: 48.4 },
  { ageMonths: 18, p3: 45.6, p15: 46.7, p50: 47.6, p85: 48.8, p97: 49.9 },
  { ageMonths: 24, p3: 46.6, p15: 47.8, p50: 48.6, p85: 49.9, p97: 51.0 },
  { ageMonths: 30, p3: 47.4, p15: 48.6, p50: 49.4, p85: 50.7, p97: 51.8 },
  { ageMonths: 36, p3: 48.0, p15: 49.2, p50: 50.0, p85: 51.3, p97: 52.4 }
];

export const IAP_HEAD_CIRC_GIRLS: GrowthDataPoint[] = [
  { ageMonths: 0, p3: 31.7, p15: 32.8, p50: 33.9, p85: 35.1, p97: 36.1 },
  { ageMonths: 3, p3: 37.4, p15: 38.5, p50: 39.5, p85: 40.7, p97: 41.8 },
  { ageMonths: 6, p3: 40.1, p15: 41.2, p50: 42.2, p85: 43.4, p97: 44.5 },
  { ageMonths: 9, p3: 41.8, p15: 42.9, p50: 43.8, p85: 45.0, p97: 46.1 },
  { ageMonths: 12, p3: 43.0, p15: 44.1, p50: 44.9, p85: 46.1, p97: 47.2 },
  { ageMonths: 18, p3: 44.4, p15: 45.6, p50: 46.5, p85: 47.7, p97: 48.8 },
  { ageMonths: 24, p3: 45.5, p15: 46.7, p50: 47.6, p85: 48.8, p97: 49.9 },
  { ageMonths: 30, p3: 46.3, p15: 47.5, p50: 48.4, p85: 49.6, p97: 50.7 },
  { ageMonths: 36, p3: 46.9, p15: 48.1, p50: 49.0, p85: 50.2, p97: 51.3 }
];

// --- 4.0 BMI FOR AGE (5 to 18 Years / 60 to 216 Months) ---
// Note: In IAP 2015 guidelines for Indian children, the 23 adult equivalent line corresponds to ~85th percentile (Overweight)
// and the 27 adult equivalent line corresponds to ~97th percentile (Obesity).
export const IAP_BMI_BOYS_5_18: GrowthDataPoint[] = [
  { ageMonths: 60, p3: 13.0, p15: 13.8, p50: 15.3, p85: 16.8, p97: 18.2 },
  { ageMonths: 72, p3: 13.1, p15: 13.9, p50: 15.4, p85: 17.2, p97: 19.0 },
  { ageMonths: 84, p3: 13.3, p15: 14.1, p50: 15.7, p85: 17.8, p97: 20.0 },
  { ageMonths: 96, p3: 13.5, p15: 14.4, p50: 16.2, p85: 18.6, p97: 21.2 },
  { ageMonths: 108, p3: 13.8, p15: 14.8, p50: 16.8, p85: 19.5, p97: 22.5 },
  { ageMonths: 120, p3: 14.2, p15: 15.3, p50: 17.5, p85: 20.5, p97: 23.9 },
  { ageMonths: 132, p3: 14.6, p15: 15.9, p50: 18.2, p85: 21.6, p97: 25.2 },
  { ageMonths: 144, p3: 15.1, p15: 16.5, p50: 19.0, p85: 22.7, p97: 26.5 },
  { ageMonths: 156, p3: 15.7, p15: 17.2, p50: 19.8, p85: 23.7, p97: 27.6 },
  { ageMonths: 168, p3: 16.3, p15: 17.9, p50: 20.6, p85: 24.6, p97: 28.5 },
  { ageMonths: 180, p3: 16.9, p15: 18.5, p50: 21.3, p85: 25.4, p97: 29.2 },
  { ageMonths: 192, p3: 17.4, p15: 19.1, p50: 21.9, p85: 26.0, p97: 29.8 },
  { ageMonths: 204, p3: 17.8, p15: 19.6, p50: 22.4, p85: 26.5, p97: 30.2 },
  { ageMonths: 216, p3: 18.2, p15: 20.0, p50: 22.8, p85: 26.9, p97: 30.5 }
];

export const IAP_BMI_GIRLS_5_18: GrowthDataPoint[] = [
  { ageMonths: 60, p3: 12.8, p15: 13.6, p50: 15.2, p85: 16.9, p97: 18.5 },
  { ageMonths: 72, p3: 12.9, p15: 13.8, p50: 15.4, p85: 17.4, p97: 19.4 },
  { ageMonths: 84, p3: 13.1, p15: 14.1, p50: 15.8, p85: 18.2, p97: 20.5 },
  { ageMonths: 96, p3: 13.4, p15: 14.5, p50: 16.4, p85: 19.1, p97: 21.8 },
  { ageMonths: 108, p3: 13.8, p15: 15.0, p50: 17.1, p85: 20.2, p97: 23.2 },
  { ageMonths: 120, p3: 14.3, p15: 15.7, p50: 17.9, p85: 21.3, p97: 24.6 },
  { ageMonths: 132, p3: 14.9, p15: 16.4, p50: 18.8, p85: 22.4, p97: 25.8 },
  { ageMonths: 144, p3: 15.5, p15: 17.1, p50: 19.6, p85: 23.4, p97: 26.8 },
  { ageMonths: 156, p3: 16.1, p15: 17.8, p50: 20.3, p85: 24.2, p97: 27.6 },
  { ageMonths: 168, p3: 16.6, p15: 18.4, p50: 20.9, p85: 24.8, p97: 28.2 },
  { ageMonths: 180, p3: 17.0, p15: 18.8, p50: 21.4, p85: 25.2, p97: 28.6 },
  { ageMonths: 192, p3: 17.3, p15: 19.1, p50: 21.7, p85: 25.5, p97: 28.9 },
  { ageMonths: 204, p3: 17.5, p15: 19.3, p50: 21.9, p85: 25.7, p97: 29.1 },
  { ageMonths: 216, p3: 17.6, p15: 19.4, p50: 22.0, p85: 25.8, p97: 29.2 }
];
