import React from 'react';
import {Composition} from 'remotion';
import {Film} from './Film';
import {TOTAL} from './beats';
import {FPS, sec} from './theme';
import {Intro, INTRO_END} from './Intro';
export const Root:React.FC=()=><>
  <Composition id="StillTrue" component={Film} durationInFrames={sec(TOTAL)} fps={FPS} width={1920} height={1080}/>
  <Composition id="Intro" component={Intro} durationInFrames={sec(INTRO_END)} fps={FPS} width={1920} height={1080}/>
</>;
