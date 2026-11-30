import { z } from "zod";

export const neuralNeuronSchema = z.object({
  id: z.string().min(1),
  label: z.string().optional(),
  activation: z.number().optional(),
  gradient: z.number().optional(),
});

export const neuralLayerSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  neurons: z.array(neuralNeuronSchema),
});

export const neuralWeightSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  weight: z.number(),
  gradient: z.number().optional(),
  highlighted: z.boolean().optional(),
});

export const neuralNetSpecSchema = z.object({
  layers: z.array(neuralLayerSchema),
  weights: z.array(neuralWeightSchema),
  mode: z.enum(["idle", "forward", "backward"]).default("idle"),
});

export type NeuralNetSpec = z.infer<typeof neuralNetSpecSchema>;

export const neuralNetChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("showActivation"),
    neuronId: z.string().min(1).optional(),
    activation: z.number().optional(),
    activations: z.record(z.string(), z.number()).optional(),
  }),
  z.object({
    action: z.literal("showGradient"),
    neuronId: z.string().min(1).optional(),
    gradient: z.number().optional(),
    from: z.string().min(1).optional(),
    to: z.string().min(1).optional(),
    edgeGradient: z.number().optional(),
  }),
  z.object({
    action: z.literal("updateWeight"),
    from: z.string().min(1),
    to: z.string().min(1),
    weight: z.number(),
  }),
]);

export type NeuralNetChange = z.infer<typeof neuralNetChangeSchema>;

export function applyNeuralNetChange(rawSpec: unknown, rawChange: unknown): NeuralNetSpec {
  const spec = neuralNetSpecSchema.parse(rawSpec);
  const change = neuralNetChangeSchema.parse(rawChange);

  switch (change.action) {
    case "showActivation": {
      const map = { ...(change.activations ?? {}) };
      if (change.neuronId && change.activation !== undefined) {
        map[change.neuronId] = change.activation;
      }
      return {
        ...spec,
        mode: "forward",
        layers: spec.layers.map((layer) => ({
          ...layer,
          neurons: layer.neurons.map((n) =>
            map[n.id] !== undefined ? { ...n, activation: map[n.id] } : n,
          ),
        })),
      };
    }

    case "showGradient": {
      return {
        ...spec,
        mode: "backward",
        layers: spec.layers.map((layer) => ({
          ...layer,
          neurons: layer.neurons.map((n) =>
            change.neuronId === n.id && change.gradient !== undefined
              ? { ...n, gradient: change.gradient }
              : n,
          ),
        })),
        weights: spec.weights.map((w) =>
          change.from && change.to && w.from === change.from && w.to === change.to
            ? {
                ...w,
                gradient: change.edgeGradient ?? change.gradient ?? w.gradient,
                highlighted: true,
              }
            : w,
        ),
      };
    }

    case "updateWeight": {
      return {
        ...spec,
        mode: "idle",
        weights: spec.weights.map((w) =>
          w.from === change.from && w.to === change.to
            ? { ...w, weight: change.weight, gradient: undefined, highlighted: true }
            : { ...w, highlighted: false },
        ),
      };
    }
  }
}
