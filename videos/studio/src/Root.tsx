import { Composition } from "remotion";
import { Pitch, Technical } from "./Video";
import timing from "./timing.json";

export const Root = () => (
  <>
    <Composition id="Pitch" component={Pitch} durationInFrames={timing.pitch.total} fps={timing.fps} width={1920} height={1080} />
    <Composition id="Technical" component={Technical} durationInFrames={timing.technical.total} fps={timing.fps} width={1920} height={1080} />
  </>
);
