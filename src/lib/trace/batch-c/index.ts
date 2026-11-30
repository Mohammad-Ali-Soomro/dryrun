import type { TraceEngine } from "../types";
import {
  aStarEngine,
  greedyBestFirstEngine,
  hillClimbingEngine,
  minimaxAlphaBetaEngine,
} from "./ai-search";
import {
  decisionTreeGainEngine,
  gradientDescentEngine,
  kMeansEngine,
  linearRegressionEngine,
  naiveBayesEngine,
  perceptronEngine,
  tinyNeuralNetEngine,
} from "./ml-algorithms";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const BATCH_C_ENGINES: TraceEngine<any>[] = [
  aStarEngine,
  greedyBestFirstEngine,
  minimaxAlphaBetaEngine,
  hillClimbingEngine,
  kMeansEngine,
  perceptronEngine,
  gradientDescentEngine,
  linearRegressionEngine,
  naiveBayesEngine,
  decisionTreeGainEngine,
  tinyNeuralNetEngine,
];

export {
  aStarEngine,
  greedyBestFirstEngine,
  minimaxAlphaBetaEngine,
  hillClimbingEngine,
  kMeansEngine,
  perceptronEngine,
  gradientDescentEngine,
  linearRegressionEngine,
  naiveBayesEngine,
  decisionTreeGainEngine,
  tinyNeuralNetEngine,
};
