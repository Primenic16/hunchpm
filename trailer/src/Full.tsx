// Intro sting + trailer in one video. The trailer's own logo opening (frames 0-45) is skipped, because the intro
// already ends on the logo; we cut straight to Haiko's first line under a white anime flash.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Intro } from "./Intro";
import { Trailer } from "./Trailer";
import timing from "./timing.json";

export const INTRO_CUT = 270;          // intro plays to here (just after Iiena's last pose, music faded)
export const TRAILER_SKIP = 46;        // trailer frames skipped (its logo opening)
export const FULL_FRAMES = INTRO_CUT + timing.total - TRAILER_SKIP;

const Flash: React.FC = () => {
  const f = useCurrentFrame();
  const o = interpolate(f, [INTRO_CUT - 4, INTRO_CUT, INTRO_CUT + 9], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return o > 0 ? <AbsoluteFill style={{ background: "#fff4fb", opacity: o }} /> : null;
};

export const Full: React.FC = () => (
  <AbsoluteFill style={{ background: "#150b22" }}>
    <Sequence durationInFrames={INTRO_CUT}><Intro end={INTRO_CUT} /></Sequence>
    <Sequence from={INTRO_CUT}>
      <Sequence from={-TRAILER_SKIP}><Trailer /></Sequence>
    </Sequence>
    <Flash />
    <Sequence from={INTRO_CUT - 6} durationInFrames={30}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.6} /></Sequence>
  </AbsoluteFill>
);
