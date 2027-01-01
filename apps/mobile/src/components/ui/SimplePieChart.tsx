import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { Text } from './Text';

export interface PieChartSegment {
  label: string;
  value: number;
  color: string;
}

interface SimplePieChartProps {
  segments: PieChartSegment[];
  size?: number;
  title?: string;
}

/**
 * Animated horizontal bar chart with colored segments (original style with animations)
 */
export const SimplePieChart: React.FC<SimplePieChartProps> = ({
  segments,
  size = 160,
  title,
}) => {
  // Calculate total value
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);

  if (total === 0) {
    return (
      <View style={styles.container}>
        {title && <Text style={styles.title}>{title}</Text>}
        <View style={styles.emptyContainer}>
          <View style={[styles.emptyCircle, { width: size, height: size }]}>
            <Text style={styles.emptyText}>No Data</Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {title && <Text style={styles.title}>{title}</Text>}

      {/* Total number */}
      <View style={styles.totalContainer}>
        <Text style={styles.totalNumber}>{total}</Text>
        <Text style={styles.totalLabel}>Total</Text>
      </View>

      {/* Animated Horizontal Bar with Segments */}
      <View style={styles.singleBarContainer}>
        {segments
          .filter((segment) => segment.value > 0)
          .map((segment, index) => {
            const percentage = (segment.value / total) * 100;
            return (
              <AnimatedBarSegment
                key={index}
                width={`${percentage}%`}
                color={segment.color}
                delay={index * 200} // Stagger animation
              />
            );
          })}
      </View>

      {/* Legend below the bar */}
      <View style={styles.legend}>
        {segments.map((segment, index) => {
          const percentage = (segment.value / total) * 100;
          return (
            <View key={index} style={styles.legendItem}>
              <View
                style={[
                  styles.colorIndicator,
                  { backgroundColor: segment.color },
                ]}
              />
              <View style={styles.legendTextContainer}>
                <Text style={styles.legendLabel}>{segment.label}</Text>
                <Text style={styles.legendValue}>
                  {segment.value} ({Math.round(percentage)}%)
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

/**
 * Animated bar segment that grows from left to right
 */
interface AnimatedBarSegmentProps {
  width: string;
  color: string;
  delay: number;
}

const AnimatedBarSegment: React.FC<AnimatedBarSegmentProps> = ({
  width,
  color,
  delay,
}) => {
  const animatedWidth = React.useMemo(() => new Animated.Value(0), []);

  React.useEffect(() => {
    // Animate width from 0 to target width
    Animated.timing(animatedWidth, {
      toValue: parseFloat(width),
      duration: 800,
      delay,
      useNativeDriver: false,
    }).start();
  }, [animatedWidth, width, delay]);

  return (
    <Animated.View
      style={[
        styles.barSegment,
        {
          width: animatedWidth.interpolate({
            inputRange: [0, 100],
            outputRange: ['0%', '100%'],
          }),
          backgroundColor: color,
        },
      ]}
    />
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 12,
    textAlign: 'center',
  },
  totalContainer: {
    alignItems: 'center',
    paddingVertical: 16,
    marginBottom: 12,
  },
  totalNumber: {
    fontSize: 36,
    fontWeight: '700',
    color: '#1f2937',
    lineHeight: 44,
  },
  totalLabel: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '500',
    marginTop: 4,
  },
  singleBarContainer: {
    flexDirection: 'row',
    gap: 2,
    height: 28,
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 16,
  },
  barSegment: {
    height: '100%',
    flexShrink: 1,
  },
  legend: {
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  colorIndicator: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
  legendTextContainer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  legendLabel: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  legendValue: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  emptyCircle: {
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingVertical: 20,
  },
  emptyText: {
    fontSize: 14,
    color: '#9ca3af',
    fontWeight: '500',
  },
});
