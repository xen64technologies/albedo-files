import { Composition } from 'remotion';
import { Intro } from './Intro';
import { DURATION, FPS, H, W } from './timing';
import { Titles } from './titles/Titles';
import { TOTAL } from './titles/data';

export const Root = () => (
  <>
    <Composition id="AlbedoIntro" component={Intro} durationInFrames={DURATION} fps={FPS} width={W} height={H} />
    <Composition id="AlbedoTitles" component={Titles} durationInFrames={TOTAL} fps={30} width={1920} height={1080} defaultProps={{ offset: 0 }} />
    <Composition id="AlbedoTitlesShort" component={Titles} durationInFrames={240} fps={30} width={1920} height={1080} defaultProps={{ offset: TOTAL - 240 }} />
  </>
);
