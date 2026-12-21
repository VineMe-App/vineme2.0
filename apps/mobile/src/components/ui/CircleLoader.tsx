import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  circleFrame,
  circleLogo,
  subscribeCircle,
  pulseFrame,
  pulseLogo,
  subscribePulse,
} from '@vineme/shared/src/circle-loader';
import { primaryColors } from '../../theme/tokens/colors';

interface Props {
  size?: number;
  color?: string;
  animated?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function CircleLoader({
  size = 96,
  color = primaryColors[500],
  animated = true,
  style,
  accessibilityLabel = 'Loading',
}: Props) {
  const page = size >= 44;
  const [frame, setFrame] = useState(() =>
    page ? circleFrame(0) : pulseFrame(0)
  );
  useEffect(() => {
    if (!animated) {
      setFrame(page ? circleFrame(0) : pulseFrame(0));
      return;
    }
    let active = true;
    let stop: (() => void) | undefined;
    function sync(reduced: boolean) {
      if (!active) return;
      stop?.();
      if (reduced) {
        setFrame(page ? circleFrame(0) : pulseFrame(0));
        stop = undefined;
      } else stop = page ? subscribeCircle(setFrame) : subscribePulse(setFrame);
    }
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      sync
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(sync)
      .catch(() => sync(true));
    return () => {
      active = false;
      stop?.();
      subscription.remove();
    };
  }, [animated, page]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={style}
    >
      <Svg width={size} height={size} viewBox="0 0 1000 1000" fill={color}>
        <Path d={page ? circleLogo : pulseLogo} opacity={frame.logoOpacity} />
        {frame.bridges.map(
          (bridge, i) => bridge && <Path key={i} {...bridge} />
        )}
        {frame.points.map((point, i) => (
          <Circle key={i} {...point} />
        ))}
      </Svg>
    </View>
  );
}
