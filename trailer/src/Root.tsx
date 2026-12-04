import { Composition } from "remotion";
import { Trailer } from "./Trailer";
import { Intro, INTRO_FRAMES } from "./Intro";
import { Full, FULL_FRAMES } from "./Full";
import timing from "./timing.json";

export const Root = () => (
  <>
    <Composition id="Trailer" component={Trailer} durationInFrames={timing.total} fps={timing.fps} width={1920} height={1080} />
    <Composition id="Intro" component={Intro} durationInFrames={INTRO_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Full" component={Full} durationInFrames={FULL_FRAMES} fps={30} width={1920} height={1080} />
  </>
);
