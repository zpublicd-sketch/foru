import React from 'react';
import { Composition } from 'remotion';
import './styles/index.css';
import { WebsiteIntro } from './compositions/WebsiteIntro';
import { LogoQRLoop } from './compositions/LogoQRLoop';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="WebsiteIntro"
        component={WebsiteIntro}
        durationInFrames={1800} // 30s @ 60fps
        fps={60}
        width={1920}
        height={1080}
      />

      <Composition
        id="LogoQRLoop"
        component={LogoQRLoop}
        durationInFrames={600} // 10s @ 60fps
        fps={60}
        width={1080}
        height={1080}
      />

      <Composition
        id="LogoQRLoopWide"
        component={LogoQRLoop}
        durationInFrames={600} // 10s @ 60fps (16:9 Screen/Booth Display)
        fps={60}
        width={1920}
        height={1080}
      />
    </>
  );
};
