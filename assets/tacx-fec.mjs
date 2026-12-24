const FRAME_SYNC = 0xA4;
const FRAME_LENGTH = 0x09;
const MESSAGE_ID = 0x4F;
const CHANNEL = 0x05;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export function encodeTacxFecFrame(dataPage) {
  if (!(dataPage instanceof Uint8Array) || dataPage.byteLength !== 8) {
    throw new TypeError('Tacx FE-C data pages must contain exactly 8 bytes.');
  }
  const frame = new Uint8Array(13);
  frame.set([FRAME_SYNC, FRAME_LENGTH, MESSAGE_ID, CHANNEL]);
  frame.set(dataPage, 4);
  let checksum = 0;
  for (let index = 1; index < frame.length - 1; index++) checksum = (checksum + frame[index]) & 0xFF;
  frame[12] = checksum;
  return frame;
}

export function encodeTacxUserConfiguration({
  riderWeightKg,
  bicycleWeightKg = 5,
  wheelCircumferenceMm,
  gearRatio = 1
}) {
  const riderWeight = clamp(finite(riderWeightKg, 75), 0, 655.34);
  const bicycleWeight = clamp(finite(bicycleWeightKg, 5), 0, 50);
  const wheelCircumference = clamp(finite(wheelCircumferenceMm, 2100), 0, 2540);
  // The low nibble is a non-negative millimetre offset to the whole centimetre.
  // Round the full diameter once, then split it; a negative offset would borrow
  // from the adjacent bike-weight nibble and corrupt both physical parameters.
  const wheelDiameterMm = Math.round(wheelCircumference / Math.PI);
  const wheelDiameterCm = Math.floor(wheelDiameterMm / 10);
  const wheelDiameterOffset = wheelDiameterMm % 10;
  const bicycleWeightRaw = Math.floor(bicycleWeight / 0.05);
  const ratio = clamp(finite(gearRatio, 1), 0.03, 7.65);
  const riderWeightRaw = Math.floor(riderWeight / 0.01);

  const dataPage = Uint8Array.from([
    0x37,
    riderWeightRaw & 0xFF,
    (riderWeightRaw >> 8) & 0xFF,
    0xFF,
    (wheelDiameterOffset & 0x0F) | ((bicycleWeightRaw & 0x0F) << 4),
    ((bicycleWeightRaw >> 4) & 0xFF) | ((bicycleWeightRaw >> 8) << 4),
    wheelDiameterCm,
    Math.floor(ratio / 0.03)
  ]);
  return encodeTacxFecFrame(dataPage);
}

export function encodeTacxTrackResistance(gradePct, rollingResistance) {
  const grade = clamp(finite(gradePct), -200, 200);
  const crr = clamp(finite(rollingResistance, 0.004), 0, 0.0127);
  const gradeRaw = Math.round((grade + 200) / 0.01);
  return encodeTacxFecFrame(Uint8Array.from([
    0x33, 0xFF, 0xFF, 0xFF, 0xFF,
    gradeRaw & 0xFF,
    (gradeRaw >> 8) & 0xFF,
    Math.round(crr / 0.00005)
  ]));
}

export function encodeTacxWindResistance(windResistanceCoefficient, windSpeedKmh, draftingFactor) {
  const coefficient = clamp(finite(windResistanceCoefficient, 0.384), 0, 2.54);
  const wind = clamp(finite(windSpeedKmh), -127, 127);
  const drafting = clamp(finite(draftingFactor, 1), 0, 1);
  return encodeTacxFecFrame(Uint8Array.from([
    0x32, 0xFF, 0xFF, 0xFF, 0xFF,
    Math.round(coefficient / 0.01),
    Math.round(wind + 127),
    Math.round(drafting / 0.01)
  ]));
}
