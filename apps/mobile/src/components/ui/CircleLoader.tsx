import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  circleFrame,
  circleLogo,
  subscribeCircle,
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
  const [frame, setFrame] = useState(() => circleFrame(0));
  useEffect(() => {
    if (!animated) {
      setFrame(circleFrame(0));
      return;
    }
    let active = true;
    let stop: (() => void) | undefined;
    function sync(reduced: boolean) {
      if (!active) return;
      stop?.();
      if (reduced) {
        setFrame(circleFrame(0));
        stop = undefined;
      } else stop = subscribeCircle(setFrame);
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
  }, [animated]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={style}
    >
      <Svg width={size} height={size} viewBox="0 0 1000 1000" fill={color}>
        <Path d={circleLogo} opacity={frame.logoOpacity} />
        {frame.bridges.map(
          (bridge, i) => bridge && <Path key={i} {...bridge} />
        )}
        {frame.points.map((point, i) => (
          <Circle key={i} {...point} r={frame.radius} />
        ))}
      </Svg>
    </View>
  );
}
