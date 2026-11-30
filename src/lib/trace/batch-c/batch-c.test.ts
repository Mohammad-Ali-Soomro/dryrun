import { describe, expect, it } from "vitest";
import { deriveBoardState } from "@/lib/board/derive";
import { parseBoardOps } from "@/lib/board/ops";
import { traceToBoardOps } from "../board-bridge";
import { runTrace } from "../registry";
import { BATCH_C_ENGINES } from "./index";

describe("Batch C: AI search (hand-verified textbook outputs)", () => {
  it("aStar finds optimal path S -> A -> C -> G (cost 5)", () => {
    const trace = runTrace("aStar", {
      nodes: ["S", "A", "B", "C", "G"],
      heuristics: { S: 5, A: 3, B: 4, C: 2, G: 0 },
      edges: [
        { from: "S", to: "A", cost: 1 },
        { from: "S", to: "B", cost: 4 },
        { from: "A", to: "C", cost: 2 },
        { from: "B", to: "G", cost: 3 },
        { from: "C", to: "G", cost: 2 },
      ],
      start: "S",
      goal: "G",
    });
    expect(trace.result).toMatchObject({ path: ["S", "A", "C", "G"], totalCost: 5 });
  });

  it("greedyBestFirst follows lowest heuristic h(B)=2 -> G", () => {
    const trace = runTrace("greedyBestFirst", {
      nodes: ["S", "A", "B", "C", "G"],
      heuristics: { S: 5, A: 4, B: 2, C: 3, G: 0 },
      edges: [
        { from: "S", to: "A", cost: 1 },
        { from: "S", to: "B", cost: 4 },
        { from: "A", to: "C", cost: 2 },
        { from: "B", to: "G", cost: 3 },
        { from: "C", to: "G", cost: 1 },
      ],
      start: "S",
      goal: "G",
    });
    expect(trace.result).toMatchObject({ path: ["S", "B", "G"], totalCost: 7 });
  });

  it("minimaxAlphaBeta returns 3 and prunes M2", () => {
    const trace = runTrace("minimaxAlphaBeta", {
      rootId: "R",
      nodes: [
        { id: "R", label: "MAX", parentId: null, role: "max" },
        { id: "L", label: "MIN", parentId: "R", role: "min" },
        { id: "M", label: "MIN", parentId: "R", role: "min" },
        { id: "L1", label: "3", parentId: "L", value: 3 },
        { id: "L2", label: "5", parentId: "L", value: 5 },
        { id: "M1", label: "2", parentId: "M", value: 2 },
        { id: "M2", label: "9", parentId: "M", value: 9 },
      ],
    });
    expect(trace.result).toEqual({ value: 3, bestLeafId: "L1", prunedIds: ["M2"] });
  });

  it("hillClimbing stops at local maximum 12 (index 3)", () => {
    const trace = runTrace("hillClimbing", {
      values: [2, 5, 9, 12, 8, 6, 15, 11],
      startIndex: 0,
    });
    expect(trace.result).toEqual({
      peakIndex: 3,
      peakValue: 12,
      path: [0, 1, 2, 3],
    });
  });
});

describe("Batch C: Machine Learning (hand-verified textbook outputs)", () => {
  it("kMeans converges centroids to (1.5, 1) and (4.5, 3.5)", () => {
    const trace = runTrace("kMeans", {
      points: [
        [1, 1],
        [2, 1],
        [4, 3],
        [5, 4],
      ],
      centroids: [
        [1, 1],
        [5, 4],
      ],
      iterations: 2,
    });
    expect(trace.result).toEqual({
      assignments: [0, 0, 1, 1],
      centroids: [
        [1.5, 1],
        [4.5, 3.5],
      ],
    });
  });

  it("perceptron updates weights accurately on 3 binary samples", () => {
    // Sample 0: (1,1) y=1 -> z=0>=0 -> yHat=1, err=0 -> w=[0,0], b=0
    // Sample 1: (1,0) y=0 -> z=0>=0 -> yHat=1, err=-1 -> w=[-1,0], b=-1
    // Sample 2: (0,1) y=0 -> z=-1<0 -> yHat=0, err=0 -> w=[-1,0], b=-1
    const trace = runTrace("perceptron", {
      weights: [0, 0],
      bias: 0,
      learningRate: 1,
      samples: [
        { x: [1, 1], y: 1 },
        { x: [1, 0], y: 0 },
        { x: [0, 1], y: 0 },
      ],
    });
    expect(trace.result).toEqual({ weights: [-1, 0], bias: -1 });
  });

  it("gradientDescent converges toward x=2 on f(x) = x^2 - 4x + 5 with lr=0.25", () => {
    // x0=0 -> x1=1 -> x2=1.5 -> x3=1.75 -> x4=1.875
    const trace = runTrace("gradientDescent", {
      a: 1,
      b: -4,
      c: 5,
      x0: 0,
      learningRate: 0.25,
      steps: 4,
    });
    expect(trace.result).toEqual({ x: 1.875, fx: 1.0156 });
  });

  it("linearRegression computes exact OLS slope 0.6 and intercept 2.2", () => {
    const trace = runTrace("linearRegression", {
      points: [
        [1, 2],
        [2, 4],
        [3, 5],
        [4, 4],
        [5, 5],
      ],
    });
    expect(trace.result).toMatchObject({ slope: 0.6, intercept: 2.2, mse: 0.48 });
  });

  it("naiveBayes computes exact posteriors Spam=0.9589, Ham=0.0411", () => {
    // Spam: 0.4 * 0.7 * 0.5 = 0.14; Ham: 0.6 * 0.1 * 0.1 = 0.006; total=0.146 -> 0.14/0.146 = 0.9589
    const trace = runTrace("naiveBayes", {
      classes: ["Spam", "Ham"],
      priors: { Spam: 0.4, Ham: 0.6 },
      likelihoods: { Spam: { free: 0.7, win: 0.5 }, Ham: { free: 0.1, win: 0.1 } },
      evidenceFeatures: ["free", "win"],
    });
    expect(trace.result).toEqual({
      posteriors: { Spam: 0.9589, Ham: 0.0411 },
      predictedClass: "Spam",
    });
  });

  it("decisionTreeGain computes parentEntropy=1 and IG(Weather)=1, IG(Wind)=0", () => {
    const trace = runTrace("decisionTreeGain", {
      rows: [
        { attributes: { Weather: "Sunny", Wind: "Weak" }, label: "No" },
        { attributes: { Weather: "Sunny", Wind: "Strong" }, label: "No" },
        { attributes: { Weather: "Rain", Wind: "Weak" }, label: "Yes" },
        { attributes: { Weather: "Rain", Wind: "Strong" }, label: "Yes" },
      ],
    });
    expect(trace.result).toEqual({
      parentEntropy: 1,
      gains: { Weather: 1, Wind: 0 },
      bestAttribute: "Weather",
      bestGain: 1,
    });
  });

  it("tinyNeuralNet runs forward pass and one backprop weight update", () => {
    // h1 = sig(0.2) = 0.5498, h2 = sig(0.4) = 0.5987
    // z_out = 0.5498*0.5 + 0.5987*(-0.2) = 0.1552 => yHat = sig(0.1552) = 0.5387
    // deltaOut = (0.5387 - 1)*0.5387*(1-0.5387) = -0.1146
    // newV1 = 0.5 - 0.5*(-0.1146*0.5498) = 0.5315
    const trace = runTrace("tinyNeuralNet", {
      x: [1, 0],
      target: 1,
      learningRate: 0.5,
      wInHid: [
        [0.2, 0.4],
        [-0.3, 0.1],
      ],
      wHidOut: [0.5, -0.2],
    });
    expect(trace.result).toMatchObject({
      h1: 0.5498,
      h2: 0.5987,
      yHat: 0.5387,
      updatedWHidOut: [0.5315, -0.1657],
    });
  });

  it("every Batch C engine replays cleanly through traceToBoardOps and deriveBoardState", () => {
    for (const engine of BATCH_C_ENGINES) {
      const trace = runTrace(engine.name, engine.defaultInput);
      const ops = parseBoardOps(traceToBoardOps(trace));
      const derived = deriveBoardState(ops);
      expect(derived.blocks.length).toBeGreaterThan(0);
    }
  });
});
