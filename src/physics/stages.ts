/**
 * How many compressor stages a pressure ratio needs. One axial stage compresses about 1.3×
 * (Mattingly p. 357 and Sec. 9-3, Examples 9-1 and 9-2), so N = ln πc / ln 1.3.
 * The model, the slider note and the glossary all read this one constant.
 */
export const STAGE_PR = 1.3;

/** Stages the pressure ratio asks for; 0 means no compression at all. */
export const compressorStages = (pic: number): number => Math.max(0, Math.round(Math.log(pic) / Math.log(STAGE_PR)));
/** Stages the 3D model draws: at least one, idle when πc ≈ 1. */
export const drawnStages = (pic: number): number => Math.max(1, compressorStages(pic));
/** Turbine stages for a compressor of n stages (a J85-class engine: 8 + 2). */
export const turbineStages = (n: number): number => (n <= 6 ? 1 : n <= 12 ? 2 : 3);
