export interface RegressionMetrics {
  mae: number;
  rmse: number;
  wape: number | null;
  r2: number | null;
  reason: string | null;
}

export interface ModelEvaluation extends RegressionMetrics {
  id: string;
  model: string;
  evaluatedAtUtc: string;
  sku?: string | null;
  productName?: string | null;
  evaluationKind?: string | null;
  dataOrigin?: string | null;
  method?: string | null;
  modelVersion?: string | null;
  datasetVersion?: string | null;
  forecastId?: string | null;
  trainingCutoffDate?: string | null;
  weeks?: { weekStart: string; actual: number; predicted: number }[] | null;
}

export interface AutomaticEvaluationStatus {
  state: string;
  startedAtUtc: string | null;
  finishedAtUtc: string | null;
  message: string | null;
  result: {created: number; unchanged: number; insufficientHistory: number; waitingForecasts: number; invalidForecasts: number} | null;
}

export interface EvaluateModelRequest {
  yTrue: number[];
  yPred: number[];
  model: string;
}
