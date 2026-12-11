import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
// real GPU in headless Chrome (WebGL with bloom and depth of field)
Config.setChromiumOpenGlRenderer('angle');
Config.setConcurrency(2);
